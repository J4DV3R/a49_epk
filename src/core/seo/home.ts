import { content as siteContent, type ContentService } from '@core/content';
import { inLocale } from '@core/content/localized';
import { largestVariant } from '@core/content/media';
import type { Concert, Media, Venue } from '@core/content/schemas';
import { splitConcerts } from '@core/domain/concertStatus';
import type { Locale } from '@core/i18n/locales';
import { JsonLdFactory } from './jsonld/factory';
import type { MusicEventInput } from './jsonld/types';
import type { JsonLdNode } from './types';

/**
 * JSON-LD de la portada: la banda (MusicGroup) con sus miembros, la prensa (`subjectOf`) y los
 * conciertos (`event`), como en `main:index.html`. Traduce el contenido a las entradas de los
 * builders; en WP6 cada módulo aportará su parte desde su `jsonld.ts`.
 */

export interface HomeJsonLdOptions {
  locale: Locale;
  /** Instante del build: decide qué conciertos son futuros (`offers`). */
  now?: Date;
  content?: ContentService;
}

function concertEvent(
  concert: Concert,
  locale: Locale,
  venues: ReadonlyMap<string, Venue>,
  media: ReadonlyMap<string, Media>,
): MusicEventInput | undefined {
  const name = inLocale(concert.name, locale);
  const venue = venues.get(concert.venue_id);
  if (name === undefined) return undefined;
  if (!venue) throw new Error(`El concierto "${concert.id}" apunta a una sala que no existe`);
  const poster = concert.poster_id ? media.get(concert.poster_id) : undefined;
  return {
    name,
    description: concert.description && inLocale(concert.description, locale),
    image: poster && largestVariant(poster).path,
    // ADR-0003: nunca la hora de puertas como inicio; sin hora de inicio, el día solo.
    startDate: concert.starts_at ?? concert.date,
    doorTime: concert.doors_at,
    endDate: concert.ends_at ?? concert.date,
    eventStatus: concert.event_status,
    location: {
      name: venue.name,
      locality: venue.city,
      country: venue.country,
      streetAddress: venue.address,
    },
    organizer: concert.organizer,
    performers: concert.lineup,
    ticketsUrl: concert.tickets_url,
  };
}

export async function homeJsonLd({
  locale,
  now = new Date(),
  content = siteContent,
}: HomeJsonLdOptions): Promise<JsonLdNode[]> {
  const [members, press, concerts, venues, media] = await Promise.all([
    content.members(),
    content.press(),
    content.concerts(),
    content.venues(),
    content.media(),
  ]);
  const { upcoming, past } = splitConcerts(concerts, (c) => c.starts_at ?? c.date, now);
  const events = [...upcoming, ...past]
    .map((c) => concertEvent(c, locale, venues, media))
    .filter((e) => e !== undefined);
  const factory = new JsonLdFactory({ locale, now });
  return [
    factory.create('MusicGroup', {
      members: members.map((m) => ({ name: m.name })),
      subjectOf: press.map((p) => ({ headline: p.title, url: p.url, publisher: p.outlet })),
      events,
    }),
  ];
}
