import type { z } from 'astro/zod';
import type { ContentSource } from '@core/content/ContentService';
import { toContentRecord } from '@core/content/record';
import type { Id } from '@core/domain/types';
import type { DatabaseProvider } from '../db/client';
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
} from '../db/schema';
import { BaseRepository, type TableWithId } from './BaseRepository';

/**
 * Contenido publicado desde la base de datos (implementa `ContentSource`, WP0). Las páginas no
 * lo usan directamente: leen a través de `ContentService` (WP2), que lo elige con el backend
 * encendido (`selectContentSource`). Solo devuelve lo publicado y valida cada registro con el
 * esquema del módulo, en la misma forma que las semillas (`toContentRecord`).
 *
 * Las colecciones se llaman como las tablas (`concerts`, `members`, `posts`…).
 *
 * Las tablas sin `status` (`media`, `venues`, `gallery_items`) se devuelven enteras: no se
 * filtran según si las enlaza contenido publicado. Eso le toca a cada módulo en WP6, que lee los
 * medios, salas y fotos a partir de sus propios registros publicados.
 */
export const CONTENT_COLLECTIONS: Readonly<Record<string, TableWithId>> = {
  settings,
  media,
  members,
  venues,
  galleries,
  gallery_items: galleryItems,
  concerts,
  posts,
  press,
  sections,
  epk_assets: epkAssets,
};

export class DbSource implements ContentSource {
  readonly #repositories = new Map<string, BaseRepository<TableWithId>>();

  constructor(
    private readonly db: DatabaseProvider,
    private readonly collections: Readonly<Record<string, TableWithId>> = CONTENT_COLLECTIONS,
  ) {}

  #repository(collection: string): BaseRepository<TableWithId> {
    let repository = this.#repositories.get(collection);
    if (!repository) {
      const table = this.collections[collection];
      if (!table) throw new Error(`Colección de contenido desconocida: "${collection}"`);
      repository = new BaseRepository(table, this.db);
      this.#repositories.set(collection, repository);
    }
    return repository;
  }

  async list<T>(collection: string, schema: z.ZodType<T>): Promise<T[]> {
    const rows = await this.#repository(collection).listPublished();
    return rows.map((row) => schema.parse(toContentRecord(row)));
  }

  async get<T>(collection: string, id: Id, schema: z.ZodType<T>): Promise<T | null> {
    const row = await this.#repository(collection).getPublished(id);
    return row ? schema.parse(toContentRecord(row)) : null;
  }
}
