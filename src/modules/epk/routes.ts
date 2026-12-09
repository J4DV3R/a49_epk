import type { Locale } from '@core/i18n/locales';
import { routePath, type PageRoute } from '@core/i18n/routes';

/** EPK (WP9, RF-20 a RF-22). Con slug en inglés (WP10), pero sin `content` solo existe en español. */
export const EPK_ROUTE: PageRoute = { name: 'epk', path: { es: 'epk', en: 'epk' } };

/** Nombre del ZIP del kit de prensa. */
export const KIT_ZIP_NAME = 'a49-kit-de-prensa.zip';

/** Ruta del ZIP del kit en un idioma (`/epk/a49-kit-de-prensa.zip`). */
export function kitZipPath(locale: Locale): string | undefined {
  const epk = routePath(EPK_ROUTE, locale);
  return epk === undefined ? undefined : `${epk}${KIT_ZIP_NAME}`;
}
