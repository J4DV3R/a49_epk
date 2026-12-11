import { getDb, type DatabaseProvider } from '@core/db';
import { sections } from '@core/db/schema';
import { BaseRepository, type BaseRepositoryOptions } from '@core/repo/BaseRepository';
import { sectionCreateSchema, sectionUpdateSchema } from './sections';

/** Textos de las secciones de la web (`banda`, `seis`…), editables desde el panel. */
export class SectionsRepository extends BaseRepository<typeof sections> {
  constructor(db: DatabaseProvider = getDb, options: BaseRepositoryOptions = {}) {
    super(sections, db, {
      schemas: { insert: sectionCreateSchema, update: sectionUpdateSchema },
      ...options,
    });
  }
}

export const sectionsRepository = new SectionsRepository();
