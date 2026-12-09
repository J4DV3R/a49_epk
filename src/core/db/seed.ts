import { existsSync } from 'node:fs';
import { readdir, readFile } from 'node:fs/promises';
import { basename, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { z } from 'astro/zod';
import { getTableColumns, sql, type SQL } from 'drizzle-orm';
import type { PgColumn, PgTable } from 'drizzle-orm/pg-core';
import { createNeonDatabase, type Database } from './client';
import {
  concerts,
  epkAssets,
  galleries,
  galleryItems,
  media,
  members,
  posts,
  press,
  sections,
  settings,
  venues,
} from './schema';
import {
  concertsBase,
  epkAssetsBase,
  galleriesBase,
  galleryItemsBase,
  mediaBase,
  membersBase,
  postsBase,
  pressBase,
  sectionsBase,
  settingsBase,
  venuesBase,
} from './zod';

/**
 * Carga las semillas de WP2 (`src/core/content/seeds/*.json`) en la base de datos.
 *
 * - Un archivo por tabla, con el nombre de la tabla (`concerts.json`) y los nombres de columna
 *   del modelo. Un objeto o una lista de objetos.
 * - Cada fila se valida con la base Zod de su tabla en modo estricto: una columna desconocida
 *   es un error, no se descarta en silencio. Los datos se insertan tal cual (no se alteran).
 * - Cada fila lleva su `id` para que la carga sea repetible (upsert por id) y para que las
 *   semillas se puedan referenciar entre sí (`venue_id`, `photo_id`…).
 * - Orden de inserción según las claves foráneas.
 *
 *     npm run db:seed          (necesita DATABASE_URL)
 */
interface SeedTable {
  table: PgTable & { id: PgColumn };
  insert: z.ZodObject;
}

export const SEED_TABLES: ReadonlyArray<readonly [string, SeedTable]> = [
  ['settings', { table: settings, insert: settingsBase.insert }],
  ['media', { table: media, insert: mediaBase.insert }],
  ['venues', { table: venues, insert: venuesBase.insert }],
  ['members', { table: members, insert: membersBase.insert }],
  ['galleries', { table: galleries, insert: galleriesBase.insert }],
  ['gallery_items', { table: galleryItems, insert: galleryItemsBase.insert }],
  ['concerts', { table: concerts, insert: concertsBase.insert }],
  ['posts', { table: posts, insert: postsBase.insert }],
  ['press', { table: press, insert: pressBase.insert }],
  ['sections', { table: sections, insert: sectionsBase.insert }],
  ['epk_assets', { table: epkAssets, insert: epkAssetsBase.insert }],
];

export const DEFAULT_SEEDS_DIR = 'src/core/content/seeds';

export interface SeedReport {
  /** Filas cargadas por tabla. */
  loaded: Record<string, number>;
  /** Semillas sin tabla (p. ej., datos que viven en `site.ts`): no se cargan. */
  skipped: string[];
}

export class SeedError extends Error {}

function rowsOf(name: string, value: unknown): Record<string, unknown>[] {
  const rows = Array.isArray(value) ? value : [value];
  return rows.map((row, index) => {
    if (!row || typeof row !== 'object' || Array.isArray(row)) {
      throw new SeedError(`${name}[${index}]: cada semilla debe ser un objeto`);
    }
    return row as Record<string, unknown>;
  });
}

function parseRow(name: string, index: number, insert: z.ZodObject, row: Record<string, unknown>) {
  const result = insert.strict().safeParse(row);
  if (!result.success) {
    const fields = result.error.issues.map((issue) => issue.path.join('.') || issue.message);
    throw new SeedError(`${name}[${index}]: no cumple el esquema (${fields.join(', ')})`);
  }
  if (name !== 'settings' && typeof row.id !== 'string') {
    throw new SeedError(
      `${name}[${index}]: falta "id" (necesario para cargar de nuevo sin duplicar)`,
    );
  }
  return result.data as Record<string, unknown>;
}

/** Valida y carga las semillas (upsert por `id`). */
export async function seedDatabase(
  db: Database,
  seeds: Readonly<Record<string, unknown>>,
): Promise<SeedReport> {
  const known = new Map(SEED_TABLES);
  const report: SeedReport = {
    loaded: {},
    skipped: Object.keys(seeds).filter((name) => !known.has(name)),
  };

  // Primero se valida todo: si una semilla falla, no se carga ninguna.
  const plan = SEED_TABLES.filter(([name]) => seeds[name] !== undefined).map(
    ([name, { table, insert }]) => ({
      name,
      table,
      rows: rowsOf(name, seeds[name]).map((row, index) => parseRow(name, index, insert, row)),
    }),
  );

  // Una sentencia por fila, construida para la conexión en la que se ejecuta.
  const statements: ((target: Database) => PromiseLike<unknown>)[] = [];
  for (const { name, table, rows } of plan) {
    const columns = getTableColumns(table) as Record<string, PgColumn>;
    for (const row of rows) {
      const set: Record<string, SQL> = {};
      for (const key of Object.keys(row)) {
        const column = columns[key];
        if (key !== 'id' && column) set[key] = sql.raw(`excluded."${column.name}"`);
      }
      statements.push((target) => {
        const insert = target.insert(table).values(row);
        return Object.keys(set).length
          ? insert.onConflictDoUpdate({ target: table.id, set })
          : insert.onConflictDoNothing();
      });
    }
    report.loaded[name] = rows.length;
  }

  try {
    await runAtomically(db, statements);
  } catch (error) {
    throw new SeedError(`No se cargó ninguna semilla: ${describeDbError(error)}`, {
      cause: error,
    });
  }
  return report;
}

/**
 * Todo o nada: si una fila falla (p. ej., una referencia a un registro que no existe), no se
 * carga ninguna. Con el driver HTTP de Neon, `batch()` (una transacción no interactiva); con
 * los demás (PGlite en las pruebas), `transaction()`.
 */
async function runAtomically(
  db: Database,
  statements: readonly ((target: Database) => PromiseLike<unknown>)[],
): Promise<void> {
  if (statements.length === 0) return;
  const batch = (db as { batch?: (queries: unknown[]) => Promise<unknown> }).batch;
  if (typeof batch === 'function') {
    await batch.call(
      db,
      statements.map((build) => build(db)),
    );
    return;
  }
  await db.transaction(async (tx) => {
    for (const build of statements) await build(tx as unknown as Database);
  });
}

/** Mensaje útil sin volcar la consulta entera (constraint y detalle de Postgres). */
function describeDbError(error: unknown): string {
  let current: unknown = error;
  for (let depth = 0; depth < 5 && current && typeof current === 'object'; depth++) {
    const { constraint, detail } = current as { constraint?: unknown; detail?: unknown };
    if (typeof constraint === 'string' || typeof detail === 'string') {
      return [constraint, detail].filter((part) => typeof part === 'string').join(': ');
    }
    current = (current as { cause?: unknown }).cause;
  }
  return error instanceof Error ? error.message : String(error);
}

/** Lee `<dir>/*.json` como `{ nombre: contenido }`. */
export async function loadSeedFiles(dir: string): Promise<Record<string, unknown>> {
  if (!existsSync(dir)) return {};
  const files = (await readdir(dir)).filter((file) => file.endsWith('.json')).sort();
  const seeds: Record<string, unknown> = {};
  for (const file of files) {
    seeds[basename(file, '.json')] = JSON.parse(await readFile(join(dir, file), 'utf8')) as unknown;
  }
  return seeds;
}

async function main(): Promise<void> {
  if (existsSync('.env')) process.loadEnvFile('.env');
  const url = process.env.DATABASE_URL;
  if (!url) throw new SeedError('Falta DATABASE_URL (ver .env.example).');
  const dir = resolve(process.argv[2] ?? DEFAULT_SEEDS_DIR);
  const report = await seedDatabase(createNeonDatabase(url), await loadSeedFiles(dir));
  console.info('Semillas cargadas:', report.loaded);
  if (report.skipped.length) console.info('Sin tabla (no se cargan):', report.skipped.join(', '));
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}
