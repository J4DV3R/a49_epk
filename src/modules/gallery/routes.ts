import type { PageRoute } from '@core/i18n/routes';

/** Galerías (WP9, RF-09): listado y galería. Con slug en inglés (WP10), pero sin `content` solo existe en español. */
export const GALLERIES_ROUTE: PageRoute = {
  name: 'galleries',
  path: { es: 'galeria', en: 'gallery' },
};
export const GALLERY_ROUTE: PageRoute = {
  name: 'gallery',
  path: { es: 'galeria/[slug]', en: 'gallery/[slug]' },
};
