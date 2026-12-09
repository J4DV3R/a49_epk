import { fileURLToPath } from 'node:url';
import { PGlite } from '@electric-sql/pglite';
import { getTableName, sql } from 'drizzle-orm';
import { PgTable } from 'drizzle-orm/pg-core';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import type { Database } from './client';
import * as schema from './schema';

/**
 * Base de datos de pruebas: Postgres en memoria (PGlite) con las migraciones reales del
 * proyecto. Solo para tests (PGlite es una dependencia de desarrollo).
 */
export const MIGRATIONS_FOLDER = fileURLToPath(new URL('./migrations', import.meta.url));

export interface TestDatabase {
  db: Database;
  client: PGlite;
  /** Vacía todas las tablas (entre pruebas). */
  reset(): Promise<void>;
  close(): Promise<void>;
}

const tableNames = (Object.values(schema) as unknown[])
  .filter((value): value is PgTable => value instanceof PgTable)
  .map((table) => getTableName(table));

export async function createTestDatabase(): Promise<TestDatabase> {
  const client = new PGlite();
  const db = drizzle({ client, schema });
  await migrate(db, { migrationsFolder: MIGRATIONS_FOLDER });
  return {
    db,
    client,
    reset: async () => {
      const list = tableNames.map((name) => `"${name}"`).join(', ');
      await db.execute(sql.raw(`truncate table ${list} restart identity cascade`));
    },
    close: () => client.close(),
  };
}
