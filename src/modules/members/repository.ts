import { getDb, type DatabaseProvider } from '@core/db';
import { members } from '@core/db/schema';
import { BaseRepository, type BaseRepositoryOptions } from '@core/repo/BaseRepository';
import { memberCreateSchema, memberRecordSchema, memberUpdateSchema } from './schema';

export class MembersRepository extends BaseRepository<typeof members> {
  constructor(db: DatabaseProvider = getDb, options: BaseRepositoryOptions = {}) {
    super(members, db, {
      schemas: {
        insert: memberCreateSchema,
        update: memberUpdateSchema,
        record: memberRecordSchema,
      },
      ...options,
    });
  }
}

export const membersRepository = new MembersRepository();
