import type { DatabaseProvider } from '../db/client';
import { DbSource } from '../repo/DbSource';
import { CachedSource } from './CachedSource';
import type { ContentSource } from './ContentService';
import { SeedSource } from './SeedSource';

/**
 * De dónde lee la web su contenido al generarse:
 * - **Backend apagado** (hoy en producción): de las semillas del repositorio. La web se construye
 *   sin base de datos (RNF-10) y el panel no existe, así que las semillas son el contenido.
 * - **Backend encendido** (`BACKEND_ENABLED=true`): de la base de datos, que es donde guarda el
 *   panel. Así, al guardar y publicar (deploy hook), la web nueva lleva lo guardado. Antes de
 *   encenderlo hay que cargar las semillas en la base de datos (`npm run db:seed`).
 *
 * Con el backend encendido nunca se vuelve a las semillas en silencio: si falta `DATABASE_URL`
 * o la base de datos no responde, el build falla y la web publicada sigue siendo la anterior.
 * Publicar las semillas desharía lo guardado en el panel.
 */
export interface ContentSourceSelection {
  backendEnabled: boolean;
  databaseConfigured: boolean;
  db: DatabaseProvider;
}

export function selectContentSource({
  backendEnabled,
  databaseConfigured,
  db,
}: ContentSourceSelection): ContentSource {
  if (!backendEnabled) return new SeedSource();
  if (!databaseConfigured) return new MissingDatabaseSource();
  return new CachedSource(new DbSource(db));
}

/** Backend encendido sin `DATABASE_URL`: cualquier lectura hace fallar el build con un motivo claro. */
export class MissingDatabaseSource implements ContentSource {
  #fail(): never {
    throw new Error(
      'BACKEND_ENABLED=true pero falta DATABASE_URL: la web no puede leer su contenido de la base de datos.',
    );
  }

  async list<T>(): Promise<T[]> {
    return this.#fail();
  }

  async get<T>(): Promise<T | null> {
    return this.#fail();
  }
}
