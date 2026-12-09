import type { PageRoute } from '@core/i18n/routes';

/**
 * Página de contacto (WP13): texto, redes, "Ver correo" y foto; con `capabilities.mail`, también
 * los formularios de contacto, contratación y newsletter. Con slug en inglés (WP10), pero sin `content` solo existe en español.
 */
export const CONTACT_ROUTE: PageRoute = {
  name: 'contact',
  path: { es: 'contacto', en: 'contact' },
};
