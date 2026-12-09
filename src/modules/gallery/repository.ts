import { getDb, type DatabaseProvider } from '@core/db';
import { galleries, galleryItems } from '@core/db/schema';
import { BaseRepository, type BaseRepositoryOptions } from '@core/repo/BaseRepository';
import {
  galleryCreateSchema,
  galleryItemCreateSchema,
  galleryItemUpdateSchema,
  galleryUpdateSchema,
} from './schema';

export class GalleriesRepository extends BaseRepository<typeof galleries> {
  constructor(db: DatabaseProvider = getDb, options: BaseRepositoryOptions = {}) {
    super(galleries, db, {
      schemas: { insert: galleryCreateSchema, update: galleryUpdateSchema },
      ...options,
    });
  }
}

/** Fotos de las galerías (CU-15). Se borran con su galería (`on delete cascade`). */
export class GalleryItemsRepository extends BaseRepository<typeof galleryItems> {
  constructor(db: DatabaseProvider = getDb, options: BaseRepositoryOptions = {}) {
    super(galleryItems, db, {
      schemas: { insert: galleryItemCreateSchema, update: galleryItemUpdateSchema },
      ...options,
    });
  }
}

export const galleriesRepository = new GalleriesRepository();
export const galleryItemsRepository = new GalleryItemsRepository();
