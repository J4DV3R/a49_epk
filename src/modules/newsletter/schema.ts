import { z } from 'astro/zod';

/** Esquemas del módulo de newsletter (WP8, R-16, RNF-07). */

export const subscriberSchema = z.strictObject({
  id: z.string(),
  email: z.email().max(254),
  locale: z.enum(['es', 'en']),
  status: z.enum(['pending', 'confirmed']),
  consent_version: z.string(),
  consented_at: z.coerce.date(),
  confirmed_at: z.coerce.date().nullable().optional(),
  created_at: z.coerce.date(),
});

export type SubscriberView = z.infer<typeof subscriberSchema>;

/** Campos públicos del formulario de alta (para `FieldFactory`). */
export const subscribeFormSchema = z.strictObject({
  email: z.email().max(254),
  privacy_accepted: z.boolean().refine((value) => value === true),
});

/** Cuerpo completo recibido por `POST /api/newsletter`. */
export const subscribeInputSchema = z.strictObject({
  email: z.email().max(254),
  locale: z.enum(['es', 'en']).optional().default('es'),
  privacy_accepted: z.boolean().refine((value) => value === true),
  website: z.string().max(200).optional(),
  altcha: z.string().min(1).optional(),
});

export const tokenInputSchema = z.strictObject({
  token: z.string().trim().min(16).max(200),
});

export const sendNewsletterSchema = z.strictObject({
  subject: z.string().trim().min(2).max(160),
  body: z.string().trim().min(5).max(8000),
  locale: z.enum(['es', 'en']).optional(),
});

export type SubscribeInput = z.infer<typeof subscribeInputSchema>;
export type SendNewsletterInput = z.infer<typeof sendNewsletterSchema>;
