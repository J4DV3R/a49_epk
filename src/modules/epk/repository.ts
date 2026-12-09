import { getDb, type DatabaseProvider } from '@core/db';
import { epkAssets } from '@core/db/schema';
import { BaseRepository, type BaseRepositoryOptions } from '@core/repo/BaseRepository';
import { epkAssetCreateSchema, epkAssetUpdateSchema } from './schema';

/** Archivos del EPK (CU-17): sustituir el rider es cambiar su `media_id`, versión y fecha. */
export class EpkAssetsRepository extends BaseRepository<typeof epkAssets> {
  constructor(db: DatabaseProvider = getDb, options: BaseRepositoryOptions = {}) {
    super(epkAssets, db, {
      schemas: { insert: epkAssetCreateSchema, update: epkAssetUpdateSchema },
      ...options,
    });
  }
}

export const epkAssetsRepository = new EpkAssetsRepository();
