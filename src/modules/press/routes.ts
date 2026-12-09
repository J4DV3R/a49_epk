import type { PageRoute } from '@core/i18n/routes';

/** Página de prensa (WP13): las menciones publicadas, con su cita y enlace. Con slug en inglés (WP10), pero sin `content` solo existe en español. */
export const PRESS_ROUTE: PageRoute = { name: 'press', path: { es: 'prensa', en: 'press' } };
