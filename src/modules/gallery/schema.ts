import { z } from 'astro/zod';
import { content as defaultContent, type ContentService } from '@core/content/ContentService';
import {
  isoDateSchema,
  publicationStatusSchema,
  slugId,
  sortOrderSchema,
  trimmedText,
} from '@core/content/fields';
import { localized } from '@core/content/localized';
import { galleriesBase, galleryItemsBase } from '@core/db/zod';

export const localizedText = z.strictObject(localized(trimmedText).shape);

const galleryFields = {
  id: slugId,
  slug: slugId,
  title: localizedText,
  description: localizedText.nullable().optional(),
  /** Día de la sesión o del concierto. */
  date: isoDateSchema.nullable().optional(),
  /** Foto de portada; sin ella, la primera de la galería. */
  cover_id: slugId.nullable().optional(),
  sort_order: sortOrderSchema,
  status: publicationStatusSchema,
};

/** Esquema de galerías refinado sobre `galleriesBase.insert` (ADR-0003 §4). */
export const gallerySchema = galleriesBase.insert.extend(galleryFields).strict();
export const galleryCreateSchema = galleriesBase.insert
  .extend({ ...galleryFields, id: slugId.optional() })
  .strict();
export const galleryUpdateSchema = galleriesBase.update
  .extend({
    slug: slugId.optional(),
    title: localizedText.optional(),
    description: galleryFields.description,
    date: galleryFields.date,
    cover_id: galleryFields.cover_id,
    sort_order: sortOrderSchema.optional(),
    status: publicationStatusSchema.optional(),
  })
  .strict();

const itemFields = {
  id: slugId,
  gallery_id: slugId,
  media_id: slugId,
  position: z.number().int().nonnegative(),
  caption: localizedText.nullable().optional(),
};

/** Fotos de una galería: cada una apunta a un `media` (con su alt y su crédito). */
export const galleryItemSchema = galleryItemsBase.insert.extend(itemFields).strict();
export const galleryItemCreateSchema = galleryItemsBase.insert
  .extend({ ...itemFields, id: slugId.optional() })
  .strict();
export const galleryItemUpdateSchema = galleryItemsBase.update
  .extend({
    position: itemFields.position.optional(),
    caption: itemFields.caption,
  })
  .strict();

export type Gallery = z.infer<typeof gallerySchema>;
export type GalleryItem = z.infer<typeof galleryItemSchema>;

/** Galerías publicadas, por `sort_order` y, a igualdad, de la más reciente a la más antigua. */
export async function listGalleries(service: ContentService = defaultContent): Promise<Gallery[]> {
  const items = await service.list('galleries', gallerySchema);
  return items.sort(
    (a, b) => a.sort_order - b.sort_order || (b.date ?? '').localeCompare(a.date ?? ''),
  );
}

/** Fotos de todas las galerías (colección `gallery_items`), por posición. */
export async function listGalleryItems(
  service: ContentService = defaultContent,
): Promise<GalleryItem[]> {
  const items = await service.list('gallery_items', galleryItemSchema);
  return items.sort((a, b) => a.position - b.position);
}
