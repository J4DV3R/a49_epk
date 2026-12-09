import { z } from 'astro/zod';
import { content as defaultContent, type ContentService } from '@core/content/ContentService';
import {
  httpsUrlSchema,
  isoDateSchema,
  publicationStatusSchema,
  slugId,
  sortOrderSchema,
  trimmedText,
} from '@core/content/fields';
import { localized } from '@core/content/localized';
import { pressBase } from '@core/db/zod';

const localizedText = z.strictObject(localized(trimmedText).shape);

const pressFields = {
  id: slugId,
  outlet: trimmedText,
  title: trimmedText,
  subtitle: trimmedText.nullable().optional(),
  author: trimmedText.nullable().optional(),
  published_on: isoDateSchema.nullable().optional(),
  url: httpsUrlSchema,
  quote: localizedText.nullable().optional(),
  concert_id: slugId.nullable().optional(),
  photo_id: slugId.nullable().optional(),
  sort_order: sortOrderSchema,
  status: publicationStatusSchema,
};

/** Esquema de prensa refinado sobre `pressBase.insert` (ADR-0003 §4). */
export const pressSchema = pressBase.insert.extend(pressFields).strict();
export const pressCreateSchema = pressBase.insert
  .extend({ ...pressFields, id: slugId.optional() })
  .strict();
export const pressUpdateSchema = pressBase.update
  .extend({
    outlet: trimmedText.optional(),
    title: trimmedText.optional(),
    subtitle: pressFields.subtitle,
    author: pressFields.author,
    published_on: pressFields.published_on,
    url: httpsUrlSchema.optional(),
    quote: pressFields.quote,
    concert_id: pressFields.concert_id,
    photo_id: pressFields.photo_id,
    sort_order: sortOrderSchema.optional(),
    status: publicationStatusSchema.optional(),
  })
  .strict();

export type Press = z.infer<typeof pressSchema>;

/** Menciones de prensa publicadas ordenadas por `sort_order`. */
export async function listPress(service: ContentService = defaultContent): Promise<Press[]> {
  const items = await service.list('press', pressSchema);
  return items.sort((a, b) => a.sort_order - b.sort_order);
}
