import type { z } from 'astro/zod';
import type { Id } from '@core/domain/types';
import {
  COLLECTIONS,
  type Concert,
  type Media,
  type Member,
  type Press,
  type Section,
  type Venue,
} from './schemas';

/**
 * Origen del contenido publicado que leen las páginas en el build. Hoy, las semillas
 * (`SeedSource`); después, la base de datos (`DbSource`, WP3). Las páginas no
 * conocen el origen: leen a través de `ContentService` (Facade).
 *
 * Cada lectura se valida con el esquema del módulo, que es la única fuente de tipos.
 */
export interface ContentSource {
  /** Registros publicados de una colección (la clave del módulo o `settings`). */
  list<T>(collection: string, schema: z.ZodType<T>): Promise<T[]>;
  /** Un registro publicado, o `null` si no existe o no está publicado. */
  get<T>(collection: string, id: Id, schema: z.ZodType<T>): Promise<T | null>;
}

/**
 * Fachada de contenido: una sola puerta de datos para las páginas, el JSON-LD, el sitemap y los
 * feeds. Devuelve solo lo publicado, validado y en el orden de la web.
 */
export class ContentService {
  readonly #source: ContentSource;

  constructor(source: ContentSource) {
    this.#source = source;
  }

  /** Acceso genérico, para colecciones con esquema propio (los módulos). */
  list<T>(collection: string, schema: z.ZodType<T>): Promise<T[]> {
    return this.#source.list(collection, schema);
  }

  get<T>(collection: string, id: Id, schema: z.ZodType<T>): Promise<T | null> {
    return this.#source.get(collection, id, schema);
  }

  /** Imágenes por id. */
  async media(): Promise<ReadonlyMap<Id, Media>> {
    const items = await this.list('media', COLLECTIONS.media);
    return new Map(items.map((m) => [m.id, m]));
  }

  /** Una imagen; falla si el contenido apunta a una que no existe. */
  async image(id: Id): Promise<Media> {
    const found = await this.get('media', id, COLLECTIONS.media);
    if (!found) throw new Error(`No existe la imagen "${id}"`);
    return found;
  }

  /** Salas por id. */
  async venues(): Promise<ReadonlyMap<Id, Venue>> {
    const items = await this.list('venues', COLLECTIONS.venues);
    return new Map(items.map((v) => [v.id, v]));
  }

  /** Miembros en el orden de los retratos. */
  async members(): Promise<Member[]> {
    const items = await this.list('members', COLLECTIONS.members);
    return items.sort((a, b) => a.sort_order - b.sort_order);
  }

  /** Conciertos publicados (para repartirlos por fecha, `splitConcerts()` de `domain/`). */
  concerts(): Promise<Concert[]> {
    return this.list('concerts', COLLECTIONS.concerts);
  }

  /** Prensa en su orden manual. */
  async press(): Promise<Press[]> {
    const items = await this.list('press', COLLECTIONS.press);
    return items.sort((a, b) => a.sort_order - b.sort_order);
  }

  /** Textos de sección en el orden de la web. */
  async sections(): Promise<Section[]> {
    const items = await this.list('sections', COLLECTIONS.sections);
    return items.sort((a, b) => a.sort_order - b.sort_order);
  }
}
