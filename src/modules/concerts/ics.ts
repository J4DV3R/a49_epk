import { site as defaultSite, type SiteConfig } from '@core/config/site';
import { inLocale } from '@core/content/localized';
import { concertStatus, isUpcoming } from '@core/domain/concertStatus';
import { addDays, TIME_ZONE, toInstant, toZonedIso } from '@core/domain/dates';
import type { Id } from '@core/domain/types';
import type { Locale } from '@core/i18n/locales';
import { routePath } from '@core/i18n/routes';
import { assertPublishable } from '@core/seo/guards';
import { CONCERT_ROUTE } from './routes';
import { isCancelled, type Concert, type Venue } from './schema';

/**
 * Generación de ficheros iCalendar (RFC 5545) para un concierto y para el feed `/conciertos.ics`.
 * - El evento empieza a la hora de inicio (`starts_at`) o, si no la hay, a la de apertura de
 *   puertas (`doors_at`): es la hora a la que hay que estar en la sala. Con hora, va con
 *   `TZID=Europe/Madrid` y el `VTIMEZONE` estándar de CET/CEST.
 * - Sin ninguna de las dos: evento de día completo (`VALUE=DATE`), sin inventar hora.
 * - `STATUS`: cancelado (`CANCELLED`), pospuesto (`TENTATIVE`) o confirmado.
 * - `URL`: las entradas si el concierto es futuro, no está cancelado y las tiene; si no, la ficha del concierto
 *   (o la web, si la ficha no existe en el idioma).
 */

const DEFAULT_DURATION_MS = 2 * 60 * 60 * 1000;
const CRLF = '\r\n';
const encoder = new TextEncoder();

export function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

/** Plegado RFC 5545: líneas de como máximo 75 octetos UTF-8, sin partir caracteres multibyte. */
export function foldIcsLine(line: string, maxOctets = 75): string {
  if (encoder.encode(line).byteLength <= maxOctets) return line;
  const lines: string[] = [];
  let current = '';
  let bytes = 0;
  let limit = maxOctets;

  for (const char of line) {
    const charBytes = encoder.encode(char).byteLength;
    if (bytes + charBytes > limit && current.length > 0) {
      lines.push(current);
      current = ` ${char}`;
      bytes = 1 + charBytes;
      limit = maxOctets;
    } else {
      current += char;
      bytes += charBytes;
    }
  }
  if (current) lines.push(current);
  return lines.join(CRLF);
}

function formatUtcStamp(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return (
    `${date.getUTCFullYear()}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}` +
    `T${pad(date.getUTCHours())}${pad(date.getUTCMinutes())}${pad(date.getUTCSeconds())}Z`
  );
}

function formatZonedLocal(instant: Date, timeZone = TIME_ZONE): string {
  const iso = toZonedIso(instant, timeZone);
  // 2026-12-04T20:30+01:00 o 2026-12-04T20:30:15+01:00
  const [datePart = '', timeAndOffset = ''] = iso.split('T');
  const timePart = timeAndOffset.replace(/[+-]\d{2}:\d{2}$/, '');
  const segments = timePart.split(':');
  const hh = segments[0] ?? '00';
  const mm = segments[1] ?? '00';
  const ss = segments[2] ?? '00';
  return `${datePart.replace(/-/g, '')}T${hh}${mm}${ss}`;
}

const VTIMEZONE_MADRID = [
  'BEGIN:VTIMEZONE',
  'TZID:Europe/Madrid',
  'X-LIC-LOCATION:Europe/Madrid',
  'BEGIN:DAYLIGHT',
  'TZOFFSETFROM:+0100',
  'TZOFFSETTO:+0200',
  'TZNAME:CEST',
  'DTSTART:19700329T020000',
  'RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU',
  'END:DAYLIGHT',
  'BEGIN:STANDARD',
  'TZOFFSETFROM:+0200',
  'TZOFFSETTO:+0100',
  'TZNAME:CET',
  'DTSTART:19701025T030000',
  'RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU',
  'END:STANDARD',
  'END:VTIMEZONE',
];

export interface IcsOptions {
  now?: Date;
  site?: SiteConfig;
}

/**
 * Inicio y fin del evento en el calendario: a la hora de inicio o, si no la hay, a la de puertas,
 * con `ends_at` o la duración por defecto; sin ninguna hora, el día completo (`YYYYMMDD`, fin
 * exclusivo). Lo comparten el `.ics` y el enlace de Google Calendar.
 */
type EventTimes =
  { allDay: false; start: string; end: string } | { allDay: true; start: string; end: string };

function eventTimes(concert: Concert): EventTimes {
  const startsAt = concert.starts_at ?? concert.doors_at;
  if (!startsAt) {
    return {
      allDay: true,
      start: concert.date.replace(/-/g, ''),
      end: addDays(concert.date, 1).replace(/-/g, ''),
    };
  }
  const start = toInstant(startsAt);
  const end = concert.ends_at
    ? toInstant(concert.ends_at)
    : new Date(start.getTime() + DEFAULT_DURATION_MS);
  return {
    allDay: false,
    start: formatZonedLocal(start, TIME_ZONE),
    end: formatZonedLocal(end, TIME_ZONE),
  };
}

function concertLocation(venue: Venue): string {
  return [venue.name, venue.address, venue.city].filter(Boolean).join(', ');
}

/** Ficha del concierto en el idioma, en absoluto; la web si la ficha no existe en él. */
function concertPageUrl(concert: Concert, locale: Locale, site: SiteConfig): string {
  const page = routePath(CONCERT_ROUTE, locale, { slug: concert.slug });
  return page ? new URL(page, site.url).href : site.url;
}

/**
 * Enlace "añadir a Google Calendar" de un concierto (plantilla de evento de Google, sin cuenta
 * ni datos nuestros de por medio): mismo título, horas, lugar y descripción que el `.ics`, más
 * la ficha. `undefined` si el concierto no tiene nombre en el idioma.
 */
export function googleCalendarEventUrl(
  concert: Concert,
  venue: Venue,
  locale: Locale,
  { site = defaultSite }: Pick<IcsOptions, 'site'> = {},
): string | undefined {
  const summary = inLocale(concert.name, locale);
  if (summary === undefined) return undefined;
  const description = concert.description ? inLocale(concert.description, locale) : undefined;
  const times = eventTimes(concert);
  const url = new URL('https://calendar.google.com/calendar/render');
  url.searchParams.set('action', 'TEMPLATE');
  url.searchParams.set('text', summary);
  url.searchParams.set('dates', `${times.start}/${times.end}`);
  if (!times.allDay) url.searchParams.set('ctz', TIME_ZONE);
  url.searchParams.set('location', concertLocation(venue));
  url.searchParams.set(
    'details',
    [description, concertPageUrl(concert, locale, site)].filter(Boolean).join('\n\n'),
  );
  const href = url.href;
  assertPublishable(href, 'El enlace de Google Calendar');
  return href;
}

/** Feed de conciertos con el esquema `webcal://`: las aplicaciones de calendario se suscriben. */
export function webcalFeedUrl(feedPath: string, site: SiteConfig = defaultSite): string {
  return new URL(feedPath, site.url).href.replace(/^https?:/, 'webcal:');
}

/** Suscripción al feed de conciertos en Google Calendar. */
export function googleCalendarFeedUrl(feedPath: string, site: SiteConfig = defaultSite): string {
  const url = new URL('https://calendar.google.com/calendar/render');
  url.searchParams.set('cid', webcalFeedUrl(feedPath, site));
  return url.href;
}

export function concertToVEventLines(
  concert: Concert,
  venue: Venue,
  locale: Locale,
  { now = new Date(), site = defaultSite }: IcsOptions = {},
): string[] | undefined {
  const summary = inLocale(concert.name, locale);
  if (summary === undefined) return undefined;

  const host = new URL(site.url).hostname;
  const description = concert.description ? inLocale(concert.description, locale) : undefined;
  const location = concertLocation(venue);
  const upcoming = isUpcoming(concertStatus(concert.starts_at ?? concert.date, now, TIME_ZONE));
  const eventUrl =
    upcoming && concert.tickets_url && !isCancelled(concert)
      ? concert.tickets_url
      : concertPageUrl(concert, locale, site);

  const lines = ['BEGIN:VEVENT', `UID:${concert.id}@${host}`, `DTSTAMP:${formatUtcStamp(now)}`];

  const times = eventTimes(concert);
  if (times.allDay) {
    lines.push(`DTSTART;VALUE=DATE:${times.start}`);
    lines.push(`DTEND;VALUE=DATE:${times.end}`);
  } else {
    lines.push(`DTSTART;TZID=${TIME_ZONE}:${times.start}`);
    lines.push(`DTEND;TZID=${TIME_ZONE}:${times.end}`);
  }

  lines.push(`SUMMARY:${escapeIcsText(summary)}`);
  lines.push(`LOCATION:${escapeIcsText(location)}`);
  if (description) lines.push(`DESCRIPTION:${escapeIcsText(description)}`);
  lines.push(`URL:${eventUrl}`);
  const status = concert.event_status;
  lines.push(
    `STATUS:${isCancelled(concert) ? 'CANCELLED' : status === 'postponed' ? 'TENTATIVE' : 'CONFIRMED'}`,
  );
  lines.push('END:VEVENT');
  return lines;
}

export function renderConcertsIcs(
  concerts: readonly Concert[],
  venues: ReadonlyMap<Id, Venue>,
  locale: Locale,
  options: IcsOptions = {},
): string {
  const site = options.site ?? defaultSite;
  const hasTimed = concerts.some((concert) => Boolean(concert.starts_at ?? concert.doors_at));
  const eventLines: string[] = [];

  for (const concert of concerts) {
    const venue = venues.get(concert.venue_id);
    if (!venue) throw new Error(`El concierto "${concert.id}" apunta a una sala que no existe`);
    const lines = concertToVEventLines(concert, venue, locale, options);
    if (lines) eventLines.push(...lines);
  }

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    `PRODID:-//${site.name}//Conciertos//${locale.toUpperCase()}`,
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeIcsText(`${site.name} · Conciertos`)}`,
    `X-WR-TIMEZONE:${TIME_ZONE}`,
    ...(hasTimed ? VTIMEZONE_MADRID : []),
    ...eventLines,
    'END:VCALENDAR',
  ];

  // El UID de RFC 5545 (<id>@<host>) tiene forma de correo; comprobamos el resto de líneas.
  for (const line of lines) {
    if (!line.startsWith('UID:')) assertPublishable(line, 'El calendario ICS');
  }
  return `${lines.map((line) => foldIcsLine(line)).join(CRLF)}${CRLF}`;
}
