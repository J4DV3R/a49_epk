import { neon } from '@neondatabase/serverless';
import { drizzle } from 'drizzle-orm/neon-http';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import * as schema from './schema';

/**
 * Cliente de la base de datos. Este archivo no lee el entorno (lo hace `./index.ts` con
 * `astro:env`), para que lo puedan usar también los scripts fuera de Astro (`seed.ts`).
 *
 * En producción: Postgres en Neon (UE) con el driver HTTP, que no mantiene conexiones abiertas
 * entre invocaciones de las funciones. No admite transacciones interactivas: los repositorios
 * usan sentencias atómicas (`ON CONFLICT`, `UPDATE … WHERE`) en lugar de transacciones.
 * En las pruebas: PGlite (`./testing.ts`), con el mismo esquema y las mismas migraciones.
 */
export type Schema = typeof schema;

/** Cualquier base de datos Postgres de Drizzle con este esquema (Neon, PGlite…). */
export type Database = PgDatabase<PgQueryResultHKT, Schema>;

/** Acceso perezoso a la base de datos: nada se conecta hasta la primera consulta. */
export type DatabaseProvider = () => Database;

export function createNeonDatabase(url: string): Database {
  return drizzle({ client: neon(url), schema });
}

/**
 * Singleton perezoso (diseño 4.4): la instancia se crea en el primer uso y se reutiliza en
 * las invocaciones siguientes de la misma función.
 */
export class LazyDatabase {
  #instance: Database | undefined;

  constructor(private readonly factory: () => Database) {}

  get(): Database {
    this.#instance ??= this.factory();
    return this.#instance;
  }

  /** Olvida la instancia (pruebas). */
  reset(): void {
    this.#instance = undefined;
  }
}
