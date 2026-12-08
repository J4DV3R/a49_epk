import type { z } from 'astro/zod';
import type { Id } from '@core/domain/types';

/**
 * Origen del contenido publicado que leen las páginas en el build. Hoy, las semillas
 * (`SeedSource`, WP2); después, la base de datos (`DbSource`, WP3). Las páginas no
 * conocen el origen: leen a través de `ContentService` (Facade, WP2).
 *
 * Cada lectura se valida con el esquema del módulo, que es la única fuente de tipos.
 */
export interface ContentSource {
  /** Registros publicados de una colección (la clave del módulo o `settings`). */
  list<T>(collection: string, schema: z.ZodType<T>): Promise<T[]>;
  /** Un registro publicado, o `null` si no existe o no está publicado. */
  get<T>(collection: string, id: Id, schema: z.ZodType<T>): Promise<T | null>;
}
