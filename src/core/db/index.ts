import { DATABASE_URL } from 'astro:env/server';
import { ServiceUnavailableError } from '../http/errors';
import { createNeonDatabase, LazyDatabase, type DatabaseProvider } from './client';

export type { Database, DatabaseProvider } from './client';

/**
 * Base de datos del servidor (Neon), creada en el primer uso. La web pública no la necesita
 * (RNF-10): solo la usan la API, el panel y los scripts.
 */
const database = new LazyDatabase(() => {
  if (!DATABASE_URL) {
    throw new ServiceUnavailableError({ cause: new Error('Falta DATABASE_URL') });
  }
  return createNeonDatabase(DATABASE_URL);
});

export const getDb: DatabaseProvider = () => database.get();

export function isDatabaseConfigured(): boolean {
  return Boolean(DATABASE_URL);
}
