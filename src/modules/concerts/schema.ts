import { z } from 'astro/zod';
import { content as defaultContent, type ContentService } from '@core/content/ContentService';
import {
  httpsUrlSchema,
  instantSchema,
  isoDateSchema,
  publicationStatusSchema,
  slugId,
  trimmedText,
} from '@core/content/fields';
import { localized } from '@core/content/localized';
import { concertsBase, venuesBase } from '@core/db/zod';
import { splitConcerts } from '@core/domain/concertStatus';
import { calendarDate } from '@core/domain/dates';
import { EVENT_STATUSES } from '@core/domain/enums';
import type { Id } from '@core/domain/types';

const localizedText = z.strictObject(localized(trimmedText).shape);

/** ISO 3166-1 alfa-2. */
const countryCode = z.string().regex(/^[A-Z]{2}$/);

const venueFields = {
  id: slugId,
  name: trimmedText,
  city: trimmedText,
  /** Solo si consta en una fuente (hoy no consta ninguna). */
  address: trimmedText.nullable().optional(),
  map_url: httpsUrlSchema.nullable().optional(),
  country: countryCode.default('ES'),
};

/** Esquema de sala refinado sobre `venuesBase.insert` (ADR-0003 §4). */
export const venueSchema = venuesBase.insert.extend(venueFields).strict();
export const venueCreateSchema = venuesBase.insert
  .extend({ ...venueFields, id: slugId.optional() })
  .strict();
export const venueUpdateSchema = venuesBase.update
  .extend({
    name: trimmedText.optional(),
    city: trimmedText.optional(),
    address: venueFields.address,
    map_url: venueFields.map_url,
    country: countryCode.optional(),
  })
  .strict();

const concertFields = {
  id: slugId,
  slug: slugId,
  date: isoDateSchema,
  starts_at: instantSchema.nullable().optional(),
  doors_at: instantSchema.nullable().optional(),
  ends_at: instantSchema.nullable().optional(),
  venue_id: slugId,
  name: localizedText,
  description: localizedText.nullable().optional(),
  organizer: trimmedText.nullable().optional(),
  event_status: z.enum(EVENT_STATUSES),
  poster_id: slugId.nullable().optional(),
  tickets_url: httpsUrlSchema.nullable().optional(),
  price_online_cents: z.number().int().nonnegative().nullable().optional(),
  price_door_cents: z.number().int().nonnegative().nullable().optional(),
  lineup: z.array(trimmedText).min(1),
  setlist: z.array(trimmedText).nullable().optional(),
  report_title: localizedText.nullable().optional(),
  report: localizedText.nullable().optional(),
  report_image_id: slugId.nullable().optional(),
  gallery_id: slugId.nullable().optional(),
  status: publicationStatusSchema,
};

function checkConcertDates(
  c: {
    date?: string;
    starts_at?: Date | null;
    doors_at?: Date | null;
    ends_at?: Date | null;
  },
  ctx: z.RefinementCtx,
) {
  if (!c.date) return;
  for (const field of ['starts_at', 'doors_at'] as const) {
    const value = c[field];
    if (value && calendarDate(value) !== c.date) {
      ctx.addIssue({
        code: 'custom',
        path: [field],
        message: `No cae el día ${c.date} en Madrid`,
      });
    }
  }
  if (c.starts_at && c.ends_at && c.ends_at.getTime() < c.starts_at.getTime()) {
    ctx.addIssue({
      code: 'custom',
      path: ['ends_at'],
      message: 'La hora de fin no puede ser anterior al inicio',
    });
  }
}

/**
 * Un concierto publicado con crónica necesita la foto de la crónica: `/banda` la pinta y sin ella
 * la web entera no se podría generar.
 */
function checkReportPhoto(
  c: {
    status?: string | undefined;
    report_title?: unknown;
    report?: unknown;
    report_image_id?: string | null | undefined;
  },
  ctx: z.RefinementCtx,
) {
  if (c.status === 'published' && c.report_title && c.report && !c.report_image_id) {
    ctx.addIssue({ code: 'custom', path: ['report_image_id'], message: 'La crónica la necesita' });
  }
}

/** Esquema de concierto refinado sobre `concertsBase.insert` (ADR-0003 §4). */
export const concertSchema = concertsBase.insert
  .extend(concertFields)
  .strict()
  .superRefine(checkConcertDates);

export const concertCreateSchema = concertsBase.insert
  .extend({ ...concertFields, id: slugId.optional() })
  .strict()
  .superRefine(checkConcertDates)
  .superRefine(checkReportPhoto);

/** Concierto completo tal como quedaría al modificarlo. */
export const concertRecordSchema = concertSchema.superRefine(checkReportPhoto);

export const concertUpdateSchema = concertsBase.update
  .extend({
    slug: slugId.optional(),
    date: isoDateSchema.optional(),
    starts_at: concertFields.starts_at,
    doors_at: concertFields.doors_at,
    ends_at: concertFields.ends_at,
    venue_id: slugId.optional(),
    name: localizedText.optional(),
    description: concertFields.description,
    organizer: concertFields.organizer,
    event_status: concertFields.event_status.optional(),
    poster_id: concertFields.poster_id,
    tickets_url: concertFields.tickets_url,
    price_online_cents: concertFields.price_online_cents,
    price_door_cents: concertFields.price_door_cents,
    lineup: concertFields.lineup.optional(),
    setlist: concertFields.setlist,
    report_title: concertFields.report_title,
    report: concertFields.report,
    report_image_id: concertFields.report_image_id,
    gallery_id: concertFields.gallery_id,
    status: publicationStatusSchema.optional(),
  })
  .strict()
  .superRefine(checkConcertDates);

export type Venue = z.infer<typeof venueSchema>;
export type Concert = z.infer<typeof concertSchema>;

/** Salas indexadas por id. */
export async function listVenues(
  service: ContentService = defaultContent,
): Promise<ReadonlyMap<Id, Venue>> {
  const items = await service.list('venues', venueSchema);
  return new Map(items.map((venue) => [venue.id, venue]));
}

/** Conciertos publicados. */
export function listConcerts(service: ContentService = defaultContent): Promise<Concert[]> {
  return service.list('concerts', concertSchema);
}

/** Un concierto cancelado no se anuncia como próximo ni lleva Entradas. */
export function isCancelled(concert: Pick<Concert, 'event_status'>): boolean {
  return concert.event_status === 'cancelled';
}

/** Reparte conciertos publicados entre próximos y anteriores para `now`. */
export function splitPublishedConcerts(items: readonly Concert[], now: Date = new Date()) {
  return splitConcerts(items, (concert) => concert.starts_at ?? concert.date, now);
}
