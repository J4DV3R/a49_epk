import { getDb, type DatabaseProvider } from '@core/db';
import { venues } from '@core/db/schema';
import { BaseRepository, type BaseRepositoryOptions } from '@core/repo/BaseRepository';
import { venueCreateSchema, venueUpdateSchema } from '@modules/concerts/schema';

export class VenuesRepository extends BaseRepository<typeof venues> {
  constructor(db: DatabaseProvider = getDb, options: BaseRepositoryOptions = {}) {
    super(venues, db, {
      schemas: { insert: venueCreateSchema, update: venueUpdateSchema },
      ...options,
    });
  }
}

export const venuesRepository = new VenuesRepository();
