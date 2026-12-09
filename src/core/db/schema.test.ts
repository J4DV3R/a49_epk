import { readdirSync, readFileSync } from 'node:fs';
import { eq, getTableName, sql } from 'drizzle-orm';
import { PgTable } from 'drizzle-orm/pg-core';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import * as schema from './schema';
import { concerts, media, settings, venues } from './schema';
import { createTestDatabase, MIGRATIONS_FOLDER, type TestDatabase } from './testing';

let t: TestDatabase;

beforeAll(async () => {
  t = await createTestDatabase();
});
afterAll(() => t.close());
beforeEach(() => t.reset());

describe('migraciones', () => {
  it('crean todas las tablas del esquema', async () => {
    const result = await t.client.query<{ table_name: string }>(
      "select table_name from information_schema.tables where table_schema = 'public'",
    );
    const created = result.rows.map((row) => row.table_name).sort();
    const declared = (Object.values(schema) as unknown[])
      .filter((value): value is PgTable => value instanceof PgTable)
      .map((table) => getTableName(table))
      .sort();
    expect(created).toEqual(declared);
  });

  it('están versionadas en el diario de drizzle-kit, una por archivo SQL', () => {
    const journal = JSON.parse(readFileSync(`${MIGRATIONS_FOLDER}/meta/_journal.json`, 'utf8')) as {
      entries: { tag: string }[];
    };
    const files = readdirSync(MIGRATIONS_FOLDER)
      .filter((file) => file.endsWith('.sql'))
      .map((file) => file.replace(/\.sql$/, ''));
    expect(journal.entries.map((entry) => entry.tag)).toEqual(files);
  });
});

describe('restricciones del esquema', () => {
  it('settings solo admite una fila (id = 1)', async () => {
    await t.db.insert(settings).values({});
    await expect(t.db.insert(settings).values({ id: 2 })).rejects.toThrow();
    const rows = await t.db.select().from(settings);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ id: 1, modules: {}, last_publish_at: null });
  });

  it('un concierto exige una sala existente y no deja borrarla', async () => {
    const concert = {
      id: 'c1',
      slug: 'c1',
      date: '2026-12-04',
      venue_id: 'v1',
      name: { es: 'Concierto' },
    };
    await expect(t.db.insert(concerts).values(concert)).rejects.toThrow();
    await t.db.insert(venues).values({ id: 'v1', name: 'Fun Club', city: 'Sevilla' });
    await t.db.insert(concerts).values(concert);
    await expect(t.db.delete(venues).where(eq(venues.id, 'v1'))).rejects.toThrow();
  });

  it('guarda los campos { es, en } y las listas como JSON, y genera id y fechas', async () => {
    await t.db.insert(venues).values({ id: 'v1', name: 'Fun Club', city: 'Sevilla' });
    const [row] = await t.db
      .insert(concerts)
      .values({
        slug: 'fun-club',
        date: '2026-12-04',
        doors_at: new Date('2026-12-04T20:30:00+01:00'),
        venue_id: 'v1',
        name: { es: 'A-49 y Mar de Plata en Fun Club' },
        lineup: ['Mar de Plata', 'A-49'],
      })
      .returning();
    expect(row?.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(row).toMatchObject({
      date: '2026-12-04',
      name: { es: 'A-49 y Mar de Plata en Fun Club' },
      lineup: ['Mar de Plata', 'A-49'],
      status: 'draft',
      event_status: 'scheduled',
    });
    expect(row?.doors_at?.toISOString()).toBe('2026-12-04T19:30:00.000Z');
    expect(row?.created_at).toBeInstanceOf(Date);
  });

  it('la ruta de cada archivo de media es única', async () => {
    const file = {
      kind: 'image' as const,
      path: 'public/img/logo.jpg',
      content_type: 'image/jpeg',
    };
    await t.db.insert(media).values(file);
    await expect(t.db.insert(media).values(file)).rejects.toThrow();
  });

  it('updated_at se actualiza al modificar', async () => {
    await t.db.insert(venues).values({ id: 'v1', name: 'Sala', city: 'Sevilla' });
    await t.db.execute(sql`update venues set updated_at = '2020-01-01T00:00:00Z'`);
    const [updated] = await t.db
      .update(venues)
      .set({ name: 'Sala Malandar' })
      .where(eq(venues.id, 'v1'))
      .returning();
    expect(updated?.updated_at.getUTCFullYear()).toBeGreaterThan(2020);
  });
});
