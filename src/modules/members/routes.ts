import type { PageRoute } from '@core/i18n/routes';

/**
 * Página de la banda (WP13, ADR-0002 §3): La banda, Seis formas, Sonido y Del ensayo al escenario,
 * con los retratos. Con slug en inglés (WP10), pero sin `content` solo existe en español. Las fichas `/banda/<miembro>/` llegarán cuando
 * algún miembro tenga bio (hoy ninguno la tiene, R-04b).
 */
export const BAND_ROUTE: PageRoute = { name: 'band', path: { es: 'banda', en: 'band' } };
