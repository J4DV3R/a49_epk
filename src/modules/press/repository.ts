import { getDb, type DatabaseProvider } from '@core/db';
import { press } from '@core/db/schema';
import { BaseRepository, type BaseRepositoryOptions } from '@core/repo/BaseRepository';
import { pressCreateSchema, pressUpdateSchema } from './schema';

export class PressRepository extends BaseRepository<typeof press> {
  constructor(db: DatabaseProvider = getDb, options: BaseRepositoryOptions = {}) {
    super(press, db, {
      schemas: { insert: pressCreateSchema, update: pressUpdateSchema },
      ...options,
    });
  }
}

export const pressRepository = new PressRepository();
