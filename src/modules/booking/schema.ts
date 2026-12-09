import { z } from 'astro/zod';
import { slugId } from '@core/content/fields';

/** Esquema mínimo del módulo en el registro; las solicitudes no se guardan en BD (RF-33). */
export const bookingRecordSchema = z.strictObject({
  id: slugId,
});

export type BookingRecord = z.infer<typeof bookingRecordSchema>;

const ES_DATE_RE = /^(\d{2})-(\d{2})-(\d{4})$/;
const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

function isValidCalendarDate(day: number, month: number, year: number): boolean {
  if (month < 1 || month > 12 || day < 1 || day > 31 || year < 1900 || year > 2100) return false;
  const candidate = new Date(Date.UTC(year, month - 1, day));
  return (
    candidate.getUTCFullYear() === year &&
    candidate.getUTCMonth() === month - 1 &&
    candidate.getUTCDate() === day
  );
}

/** Valida fechas `DD-MM-AAAA` o `AAAA-MM-DD` y las normaliza al formato visible `DD-MM-AAAA`. */
export function normalizeBookingDate(raw: string): string | null {
  const trimmed = raw.trim();
  const esMatch = ES_DATE_RE.exec(trimmed);
  if (esMatch) {
    const day = Number(esMatch[1]);
    const month = Number(esMatch[2]);
    const year = Number(esMatch[3]);
    return isValidCalendarDate(day, month, year) ? trimmed : null;
  }
  const isoMatch = ISO_DATE_RE.exec(trimmed);
  if (isoMatch) {
    const year = Number(isoMatch[1]);
    const month = Number(isoMatch[2]);
    const day = Number(isoMatch[3]);
    return isValidCalendarDate(day, month, year)
      ? `${isoMatch[3]}-${isoMatch[2]}-${isoMatch[1]}`
      : null;
  }
  return null;
}

/** Validación de envío para `POST /api/booking` (WP8, RF-33, RNF-08). */
export const bookingFormSchema = z.strictObject({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(254),
  organization: z.string().trim().min(2).max(120).optional(),
  event_date: z
    .string()
    .trim()
    .refine((value) => normalizeBookingDate(value) !== null),
  venue_or_city: z.string().trim().min(2).max(160),
  details: z.string().trim().min(10).max(4000),
  privacy_accepted: z.boolean().refine((value) => value === true),
  website: z.string().max(200).optional(),
  altcha: z.string().min(1).optional(),
});

export type BookingFormInput = z.infer<typeof bookingFormSchema>;
