import type { z } from 'astro/zod';
import type { Id } from '@core/domain/types';
import { SeedSource } from './SeedSource';

/**
 * Origen del contenido publicado que leen las páginas en el build. Hoy, las semillas
 * (`SeedSource`); después, la base de datos (`DbSource`, WP3). Las páginas y los módulos no
 * conocen el origen: leen a través de `ContentService` (Facade).
 *
 * Cada lectura se valida con el esquema del módulo, que es la única fuente de tipos.
 */
export interface ContentSource {
  /** Registros publicados de una colección (la clave del módulo o tabla). */
  list<T>(collection: string, schema: z.ZodType<T>): Promise<T[]>;
  /** Un registro publicado, o `null` si no existe o no está publicado. */
  get<T>(collection: string, id: Id, schema: z.ZodType<T>): Promise<T | null>;
}

/**
 * Fachada genérica de contenido (ADR-0003 §4): una sola puerta de datos para los módulos,
 * las páginas y los generadores. Los accesos con tipo viven en cada módulo y en `media.ts`/`sections.ts`.
 */
export class ContentService {
  readonly #source: ContentSource;

  constructor(source: ContentSource) {
    this.#source = source;
  }

  list<T>(collection: string, schema: z.ZodType<T>): Promise<T[]> {
    return this.#source.list(collection, schema);
  }

  get<T>(collection: string, id: Id, schema: z.ZodType<T>): Promise<T | null> {
    return this.#source.get(collection, id, schema);
  }
}

/** Contenido de la web para las páginas y los módulos. */
export const content = new ContentService(new SeedSource());
