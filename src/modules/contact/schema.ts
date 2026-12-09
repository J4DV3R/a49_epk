import { z } from 'astro/zod';
import { slugId } from '@core/content/fields';

/** Esquema mínimo hasta WP8 (formulario público de contacto sin guardar en BD). */
export const contactSchema = z.strictObject({
  id: slugId,
});

export type ContactRecord = z.infer<typeof contactSchema>;
