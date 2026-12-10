import type { z } from 'astro/zod';
import type { Id } from '@core/domain/types';
import { isPublished, type Publishable } from '@core/domain/visibility';
import type { ContentSource } from './ContentService';
import { toContentRecord } from './record';

/**
 * Contenido desde las semillas (`src/core/content/seeds/<colección>.json`): cada archivo es una
 * lista de registros con los nombres de columna del modelo. Es el origen del build mientras el
 * backend está apagado (`selectContentSource`), y de él salen los datos iniciales de la BD.
 *
 * Solo devuelve lo publicado: un borrador (`status: "draft"`) nunca llega a las páginas. Una
 * colección sin archivo es una colección vacía (el módulo no tiene contenido y no se muestra).
 */

type SeedFiles = Readonly<Record<string, unknown>>;

const files = import.meta.glob<unknown>('./seeds/*.json', { eager: true, import: 'default' });

/** Semillas del repositorio por colección (nombre del archivo sin `.json`). */
export const SEED_FILES: SeedFiles = Object.fromEntries(
  Object.entries(files).map(([path, data]) => [path.replace(/^.*\/|\.json$/g, ''), data]),
);

const hasId = (row: unknown): row is { id: Id } =>
  typeof row === 'object' && row !== null && typeof (row as { id?: unknown }).id === 'string';

export class SeedSource implements ContentSource {
  readonly #files: SeedFiles;

  constructor(files: SeedFiles = SEED_FILES) {
    this.#files = files;
  }

  #rows(collection: string): unknown[] {
    const rows = this.#files[collection];
    if (rows === undefined) return [];
    if (!Array.isArray(rows)) throw new Error(`seeds/${collection}.json debe ser una lista`);
    return rows;
  }

  #parse<T>(collection: string, row: unknown, schema: z.ZodType<T>): T {
    const result = schema.safeParse(toContentRecord(row));
    if (result.success) return result.data;
    const where = hasId(row) ? `"${row.id}"` : 'sin id';
    const issues = result.error.issues
      .map((i) => `${i.path.join('.') || '(registro)'}: ${i.message}`)
      .join('; ');
    throw new Error(`seeds/${collection}.json, registro ${where}: ${issues}`);
  }

  async list<T>(collection: string, schema: z.ZodType<T>): Promise<T[]> {
    return this.#rows(collection)
      .filter((row) => isPublished.isSatisfiedBy(row as Publishable))
      .map((row) => this.#parse(collection, row, schema));
  }

  async get<T>(collection: string, id: Id, schema: z.ZodType<T>): Promise<T | null> {
    const row = this.#rows(collection).find((r) => hasId(r) && r.id === id);
    if (row === undefined || !isPublished.isSatisfiedBy(row as Publishable)) return null;
    return this.#parse(collection, row, schema);
  }
}
