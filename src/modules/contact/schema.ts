import { z } from 'astro/zod';
import { slugId } from '@core/content/fields';

/** Esquema del registro del módulo (WP0-WP7). Los mensajes de contacto no se guardan en BD. */
export const contactSchema = z.strictObject({
  id: slugId,
});

export type ContactRecord = z.infer<typeof contactSchema>;

/** Validación de envío para `POST /api/contact` (WP8, RF-32, RNF-08). */
export const contactFormSchema = z.strictObject({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(254),
  subject: z.string().trim().min(2).max(160).optional(),
  message: z.string().trim().min(10).max(4000),
  privacy_accepted: z.boolean().refine((value) => value === true),
  website: z.string().max(200).optional(),
  altcha: z.string().min(1).optional(),
});

export type ContactFormInput = z.infer<typeof contactFormSchema>;
