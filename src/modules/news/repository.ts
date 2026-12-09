import { getDb, type DatabaseProvider } from '@core/db';
import { posts } from '@core/db/schema';
import type { Id } from '@core/domain/types';
import {
  BaseRepository,
  type BaseRepositoryOptions,
  type ChangeContext,
} from '@core/repo/BaseRepository';
import { postCreateSchema, postUpdateSchema } from './schema';

type PostRow = typeof posts.$inferSelect;
type PostInsert = typeof posts.$inferInsert;

/**
 * Noticias (CU-16). Al publicar, si no tiene fecha de publicación, se pone la del momento. Cuando
 * una noticia pasa a publicada (al crearla o al cambiar su estado), además de `content.saved`
 * se emite `news.published`, que puede usar la newsletter para avisar.
 */
export class NewsRepository extends BaseRepository<typeof posts> {
  /** Noticias que no estaban publicadas antes de la modificación en curso. */
  readonly #wasDraft = new Set<Id>();

  constructor(db: DatabaseProvider = getDb, options: BaseRepositoryOptions = {}) {
    super(posts, db, {
      schemas: { insert: postCreateSchema, update: postUpdateSchema },
      ...options,
    });
  }

  /* eslint-disable @typescript-eslint/no-unused-vars -- firma completa de los ganchos */
  protected override async beforeCreate(
    data: PostInsert,
    _context: ChangeContext,
  ): Promise<PostInsert> {
    return withPublishDate(data);
  }

  protected override async beforeUpdate(
    id: Id,
    patch: Partial<PostInsert>,
    _context: ChangeContext,
  ): Promise<Partial<PostInsert>> {
    const current = await this.get(id);
    if (current && current.status !== 'published') this.#wasDraft.add(id);
    return patch.status === 'published' && !current?.published_at ? withPublishDate(patch) : patch;
  }

  /* eslint-enable @typescript-eslint/no-unused-vars */

  protected override async afterSave(
    row: PostRow,
    operation: 'create' | 'update',
    context: ChangeContext,
  ): Promise<void> {
    await super.afterSave(row, operation, context);
    const justPublished =
      row.status === 'published' && (operation === 'create' || this.#wasDraft.has(row.id));
    this.#wasDraft.delete(row.id);
    if (justPublished) {
      await this.events?.emit('news.published', {
        id: row.id,
        slug: row.slug,
        userId: context.userId ?? null,
      });
    }
  }
}

function withPublishDate<T extends Partial<PostInsert>>(data: T): T {
  return data.status === 'published' && !data.published_at
    ? { ...data, published_at: new Date() }
    : data;
}

export const newsRepository = new NewsRepository();
