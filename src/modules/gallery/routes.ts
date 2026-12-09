import type { PageRoute } from '@core/i18n/routes';

/** Galerías (WP9, RF-09): listado y galería. Solo en español hasta WP10. */
export const GALLERIES_ROUTE: PageRoute = { name: 'galleries', path: { es: 'galeria' } };
export const GALLERY_ROUTE: PageRoute = { name: 'gallery', path: { es: 'galeria/[slug]' } };
