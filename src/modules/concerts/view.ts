import { inLocale } from '@core/content/localized';
import type { PageView, ViewImage } from '@core/content/view';
import { formatDate, formatTime } from '@core/domain/dates';
import { t } from '@core/i18n';
import { LOCALE_TAGS, type Locale } from '@core/i18n/locales';
import { routePath } from '@core/i18n/routes';
import type { EventItem } from '@ui/EventList.astro';
import { largestPath } from '@ui/media';
import { uiText } from '@ui/text';
import { CONCERT_ROUTE } from './routes';
import { isCancelled, splitPublishedConcerts, type Concert, type Venue } from './schema';

/**
 * Vistas de conciertos, compartidas por la portada (cierre con el próximo concierto), el listado
 * `/conciertos` y la ficha (R-19). Los datos salen del modelo; aquí solo se dan en el idioma.
 */

export function venueOf(concert: Concert, venues: ReadonlyMap<string, Venue>): Venue {
  const venue = venues.get(concert.venue_id);
  if (!venue) throw new Error(`Falta la sala de "${concert.id}"`);
  return venue;
}

/** Ficha del concierto en el idioma, o `undefined` si no existe en él. */
export function concertPath(concert: Concert, locale: Locale): string | undefined {
  return routePath(CONCERT_ROUTE, locale, { slug: concert.slug });
}

/** Cartel del concierto (miniatura y destino del visor), si tiene y tiene alt en el idioma. */
export function concertPoster(concert: Concert, view: PageView, preferredWidth = 500) {
  const poster: ViewImage | undefined = view.maybeImage(concert.poster_id, preferredWidth);
  return poster
    ? {
        image: poster.image,
        href: largestPath(poster.asset),
        /** Archivo de origen en el repositorio (para la imagen OG). */
        source: poster.asset.source ?? `public${largestPath(poster.asset)}`,
        alt: poster.alt,
        width: poster.asset.width,
        height: poster.asset.height,
      }
    : undefined;
}

/**
 * Aviso de que el concierto no sigue como se anunció ("Cancelado", "Pospuesto"…), o `undefined`
 * si va según lo previsto. En uno que ya pasó solo se avisa si no llegó a celebrarse ese día.
 */
export function statusLabel(concert: Concert, locale: Locale, now?: Date): string | undefined {
  const status = concert.event_status;
  if (status === 'scheduled') return undefined;
  if (wasHeld(concert) && splitPublishedConcerts([concert], now).past.length > 0) return undefined;
  return t(`concerts.status.${status}`, locale);
}

/** El concierto se celebra (o se celebró) en su fecha: ni cancelado ni pospuesto. */
export function wasHeld(concert: Concert): boolean {
  return !isCancelled(concert) && concert.event_status !== 'postponed';
}

/**
 * Concierto destacado de la portada: el próximo que no esté cancelado (si todos lo están, el
 * primero, con su aviso) o, sin ninguno próximo, el último que se celebró.
 */
export function featuredConcert(concerts: readonly Concert[], now?: Date) {
  const { upcoming, past } = splitPublishedConcerts(concerts, now);
  const next = upcoming.find((c) => !isCancelled(c)) ?? upcoming[0];
  return { concert: next ?? past.find(wasHeld), isNext: next !== undefined };
}

/** Datos del título para Google de una ficha: todas las bandas del cartel, sala, ciudad y fecha. */
export function titleParams(concert: Concert, venue: Venue, locale: Locale) {
  return {
    bands: new Intl.ListFormat(LOCALE_TAGS[locale]).format(concert.lineup),
    venue: venue.name,
    city: venue.city,
    date: formatDate(concert.date, locale, 'short'),
  };
}

/** Fila del listado de conciertos (`EventList`), con enlace a su ficha si existe. */
export function concertEventItem(
  concert: Concert,
  venues: ReadonlyMap<string, Venue>,
  view: PageView,
  upcoming: boolean,
): EventItem {
  const { locale } = view;
  const venue = venueOf(concert, venues);
  return {
    date: { iso: concert.date, label: formatDate(concert.date, locale, 'short') },
    venue: venue.name,
    city: venue.city,
    status: statusLabel(concert, locale),
    href: concertPath(concert, locale),
    poster: concertPoster(concert, view),
    tickets:
      upcoming && concert.tickets_url && !isCancelled(concert)
        ? { href: concert.tickets_url, label: uiText('ui.concerts.tickets', locale) }
        : undefined,
  };
}

/** Línea del próximo concierto en el cierre de la portada. */
export function nextConcertClosing(
  concert: Concert | undefined,
  venues: ReadonlyMap<string, Venue>,
  locale: Locale,
) {
  if (!concert) return undefined;
  const venue = venueOf(concert, venues);
  return {
    dateLabel: formatDate(concert.date, locale, 'long'),
    venue: venue.name,
    city: venue.city,
    status: statusLabel(concert, locale),
    ticketsUrl: concert.tickets_url ?? undefined,
  };
}

/** Hora de puertas para mostrar (`20:30`), si se conoce. */
export function doorsLabel(concert: Concert): string | undefined {
  return concert.doors_at ? formatTime(concert.doors_at) : undefined;
}

/** Precio en euros sin decimales si son redondos (`7 €`, `7,50 €`). */
export function formatEuros(cents: number, locale: Locale): string {
  return new Intl.NumberFormat(LOCALE_TAGS[locale], {
    style: 'currency',
    currency: 'EUR',
    minimumFractionDigits: cents % 100 === 0 ? 0 : 2,
  }).format(cents / 100);
}

/**
 * Precios del cartel (online y taquilla), también en conciertos pasados (decisión del usuario,
 * 2026-12-10): `Entradas: 7 € online · 10 € en taquilla`. Sin ningún precio, nada.
 */
export function pricesLabel(concert: Concert, locale: Locale): string | undefined {
  const parts = [
    concert.price_online_cents != null &&
      t('concerts.detail.price.online', locale, {
        price: formatEuros(concert.price_online_cents, locale),
      }),
    concert.price_door_cents != null &&
      t('concerts.detail.price.door', locale, {
        price: formatEuros(concert.price_door_cents, locale),
      }),
  ].filter((part): part is string => typeof part === 'string');
  return parts.length > 0
    ? t('concerts.detail.prices', locale, { prices: parts.join(' · ') })
    : undefined;
}

/** Crónica del concierto ("El primer paso"), si existe en el idioma y tiene foto. */
export function concertReport(concert: Concert, view: PageView) {
  const { locale } = view;
  const title = concert.report_title && inLocale(concert.report_title, locale);
  const report = concert.report && inLocale(concert.report, locale);
  if (!title || !report) return undefined;
  const photo = view.image(concert.report_image_id, 1200);
  return { title, report, image: photo.image, imageAlt: photo.alt };
}
