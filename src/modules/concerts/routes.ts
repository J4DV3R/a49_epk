import type { PageRoute } from '@core/i18n/routes';

/**
 * Rutas públicas de conciertos (WP13). Sin `content`, solo existen en español: la versión en
 * inglés llega con WP10, cuando la banda escriba los textos.
 */
export const CONCERTS_ROUTE: PageRoute = { name: 'concerts', path: { es: 'conciertos' } };

/** Ficha de un concierto (R-19): `/conciertos/<slug>/`. */
export const CONCERT_ROUTE: PageRoute = { name: 'concert', path: { es: 'conciertos/[slug]' } };

/** Calendario de un concierto y feed suscribible (`src/pages/conciertos*.ics.ts`). */
export const concertIcsPath = (slug: string) => `/conciertos/${slug}.ics`;
export const CONCERTS_FEED_PATH = '/conciertos.ics';
