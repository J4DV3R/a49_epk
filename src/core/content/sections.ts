import { z } from 'astro/zod';
import { sectionsBase } from '@core/db/zod';
import { content as defaultContent, type ContentService } from './ContentService';
import { withDossierTexts } from './dossierTexts';
import { publicationStatusSchema, slugId, sortOrderSchema, trimmedText } from './fields';
import { localized } from './localized';

/** Párrafo de una sección de texto. `lead` = texto destacado (`p.lead` de main). */
export const paragraphSchema = z.strictObject({
  /** Para señalar un párrafo concreto (`instrumentos`). */
  key: slugId.optional(),
  text: z.strictObject(localized(trimmedText).shape),
  lead: z.boolean().optional(),
});

const sectionFields = {
  /** Ancla de la sección en main (`banda`, `seis`…). */
  id: slugId,
  sort_order: sortOrderSchema,
  title: z.strictObject(localized(trimmedText).shape),
  paragraphs: z.array(paragraphSchema),
  image_id: slugId.nullable().optional(),
  status: publicationStatusSchema,
};

/** Textos de sección de la web refinados sobre `sectionsBase.insert` (ADR-0003 §4). */
export const sectionSchema = sectionsBase.insert.extend(sectionFields).strict();
export const sectionCreateSchema = sectionsBase.insert
  .extend({ ...sectionFields, id: slugId.optional() })
  .strict();
export const sectionUpdateSchema = sectionsBase.update
  .extend({
    sort_order: sortOrderSchema.optional(),
    title: sectionFields.title.optional(),
    paragraphs: sectionFields.paragraphs.optional(),
    image_id: sectionFields.image_id,
    status: publicationStatusSchema.optional(),
  })
  .strict();

export type Paragraph = z.infer<typeof paragraphSchema>;
export type Section = z.infer<typeof sectionSchema>;

/** Textos de sección en el orden de la web. */
export async function listSections(service: ContentService = defaultContent): Promise<Section[]> {
  const items = await service.list('sections', sectionSchema);
  const sorted = items.sort((a, b) => a.sort_order - b.sort_order);
  return service === defaultContent ? sorted.map(withDossierTexts) : sorted;
}
