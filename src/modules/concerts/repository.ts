import { getDb, type DatabaseProvider } from '@core/db';
import { concerts } from '@core/db/schema';
import { BaseRepository, type BaseRepositoryOptions } from '@core/repo/BaseRepository';
import { concertCreateSchema, concertUpdateSchema } from './schema';

export class ConcertsRepository extends BaseRepository<typeof concerts> {
  constructor(db: DatabaseProvider = getDb, options: BaseRepositoryOptions = {}) {
    super(concerts, db, {
      schemas: { insert: concertCreateSchema, update: concertUpdateSchema },
      ...options,
    });
  }
}

export const concertsRepository = new ConcertsRepository();
