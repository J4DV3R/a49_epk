import { z } from 'astro/zod';
import { content as defaultContent, type ContentService } from '@core/content/ContentService';
import { instantSchema, publicationStatusSchema, slugId, trimmedText } from '@core/content/fields';
import { localized } from '@core/content/localized';
import { postsBase } from '@core/db/zod';

const localizedText = z.strictObject(localized(trimmedText).shape);

const postFields = {
  id: slugId,
  slug: slugId,
  title: localizedText,
  excerpt: localizedText.nullable().optional(),
  /** Texto plano; los párrafos van separados por una línea en blanco. */
  body: localizedText,
  cover_id: slugId.nullable().optional(),
  /** Fecha de publicación; si es futura, la noticia no sale hasta esa fecha. */
  published_at: instantSchema.nullable().optional(),
  status: publicationStatusSchema,
};

/** Esquema de noticias refinado sobre `postsBase.insert` (ADR-0003 §4). */
export const postSchema = postsBase.insert.extend(postFields).strict();
export const postCreateSchema = postsBase.insert
  .extend({ ...postFields, id: slugId.optional() })
  .strict();
export const postUpdateSchema = postsBase.update
  .extend({
    slug: slugId.optional(),
    title: localizedText.optional(),
    excerpt: postFields.excerpt,
    body: localizedText.optional(),
    cover_id: postFields.cover_id,
    published_at: postFields.published_at,
    status: publicationStatusSchema.optional(),
  })
  .strict();

export type Post = z.infer<typeof postSchema>;

/** Noticias publicadas (colección `posts`), de la más reciente a la más antigua. */
export async function listPosts(service: ContentService = defaultContent): Promise<Post[]> {
  const items = await service.list('posts', postSchema);
  return items.sort((a, b) => (b.published_at?.getTime() ?? 0) - (a.published_at?.getTime() ?? 0));
}
