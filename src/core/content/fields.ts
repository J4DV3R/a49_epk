import { z } from 'astro/zod';
import { isIsoDate, isIsoDateTime } from '@core/domain/dates';
import { PUBLICATION_STATUSES } from '@core/domain/enums';
import { SLUG_PATTERN } from '@core/domain/slug';

/** Primitivas Zod compartidas por los esquemas refinados sobre `drizzle-zod` (ADR-0003). */
export const trimmedText = z.string().trim().min(1);
export const slugId = z.string().regex(SLUG_PATTERN, 'Minúsculas, números y guiones');
export const sortOrderSchema = z.number().int().nonnegative();
export const publicationStatusSchema = z.enum(PUBLICATION_STATUSES);
export const positiveIntSchema = z.number().int().positive();
export const sitePathSchema = z
  .string()
  .regex(/^\/(?!\/)[\w\-./]+$/, 'Ruta dentro de la web, con una "/"')
  .refine((path) => !path.includes('..'), 'Ruta sin segmentos ".."');
export const httpsUrlSchema = z.url({ protocol: /^https$/ });
export const isoDateSchema = z.string().refine(isIsoDate, 'Fecha AAAA-MM-DD');

export const instantSchema = z.union([
  z.date().refine((date) => !Number.isNaN(date.getTime()), 'Instante no válido'),
  z
    .string()
    .refine(isIsoDateTime, 'Fecha y hora ISO 8601 con desfase')
    .transform((value) => new Date(value)),
]);
