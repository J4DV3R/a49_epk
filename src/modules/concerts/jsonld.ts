import { content as defaultContent, type ContentService } from '@core/content/ContentService';
import { inLocale } from '@core/content/localized';
import { largestVariant, listMedia, type Media } from '@core/content/media';
import type { Id } from '@core/domain/types';
import type { Locale } from '@core/i18n/locales';
import { JsonLdFactory } from '@core/seo/jsonld/factory';
import type { MusicEventInput } from '@core/seo/jsonld/types';
import type { JsonLdNode } from '@core/seo/types';
import {
  listConcerts,
  listVenues,
  splitPublishedConcerts,
  type Concert,
  type Venue,
} from './schema';

/** Traduce un concierto publicado a `MusicEventInput` en `locale` (ADR-0003). */
export function concertEventInput(
  concert: Concert,
  locale: Locale,
  venues: ReadonlyMap<Id, Venue>,
  media: ReadonlyMap<Id, Media>,
): MusicEventInput | undefined {
  const name = inLocale(concert.name, locale);
  if (name === undefined) return undefined;
  const venue = venues.get(concert.venue_id);
  if (!venue) throw new Error(`El concierto "${concert.id}" apunta a una sala que no existe`);
  const poster = concert.poster_id ? media.get(concert.poster_id) : undefined;
  return {
    name,
    description: concert.description ? inLocale(concert.description, locale) : undefined,
    image: poster ? largestVariant(poster).path : undefined,
    // ADR-0003: nunca la hora de puertas como inicio; sin hora de inicio, el día solo.
    startDate: concert.starts_at ?? concert.date,
    doorTime: concert.doors_at ?? undefined,
    endDate: concert.ends_at ?? concert.date,
    eventStatus: concert.event_status,
    location: {
      name: venue.name,
      locality: venue.city,
      country: venue.country,
      streetAddress: venue.address ?? undefined,
    },
    organizer: concert.organizer ?? undefined,
    performers: concert.lineup,
    ticketsUrl: concert.tickets_url ?? undefined,
  };
}

/** Eventos ordenados (próximos + anteriores) para `MusicGroup.event`. */
export async function concertsEventInputs(
  locale: Locale,
  now: Date = new Date(),
  service: ContentService = defaultContent,
): Promise<MusicEventInput[]> {
  const [concerts, venues, media] = await Promise.all([
    listConcerts(service),
    listVenues(service),
    listMedia(service),
  ]);
  const { upcoming, past } = splitPublishedConcerts(concerts, now);
  return [...upcoming, ...past]
    .map((concert) => concertEventInput(concert, locale, venues, media))
    .filter((event): event is MusicEventInput => event !== undefined);
}

/** Nodos JSON-LD `MusicEvent` individuales para las páginas de conciertos (WP13). */
export async function concertsJsonLd(
  locale: Locale,
  now: Date = new Date(),
  service: ContentService = defaultContent,
): Promise<JsonLdNode[]> {
  const factory = new JsonLdFactory({ locale, now });
  const events = await concertsEventInputs(locale, now, service);
  return events.map((event) => factory.create('MusicEvent', event));
}
