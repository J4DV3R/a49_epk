import type { PageRoute } from '@core/i18n/routes';

/**
 * Rutas públicas de conciertos (WP13). Tienen slug en inglés (WP10), pero sin `content` solo
 * existen en español: la versión en inglés llega cuando la banda escriba los textos.
 */
export const CONCERTS_ROUTE: PageRoute = {
  name: 'concerts',
  path: { es: 'conciertos', en: 'concerts' },
};

/** Ficha de un concierto (R-19): `/conciertos/<slug>/`. */
export const CONCERT_ROUTE: PageRoute = {
  name: 'concert',
  path: { es: 'conciertos/[slug]', en: 'concerts/[slug]' },
};

/** Calendario de un concierto y feed suscribible (`src/pages/conciertos*.ics.ts`). */
export const concertIcsPath = (slug: string) => `/conciertos/${slug}.ics`;
export const CONCERTS_FEED_PATH = '/conciertos.ics';

/** Imagen OG del concierto (RF-41), generada en el build: `src/pages/og/conciertos/[slug].jpg.ts`. */
export const concertOgPath = (slug: string) => `/og/conciertos/${slug}.jpg`;
