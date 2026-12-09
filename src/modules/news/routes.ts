import type { Locale } from '@core/i18n/locales';
import { routePath, type PageRoute } from '@core/i18n/routes';

/** Noticias (WP9): listado y noticia. Solo en español hasta WP10. */
export const NEWS_ROUTE: PageRoute = { name: 'news', path: { es: 'noticias' } };
export const POST_ROUTE: PageRoute = { name: 'post', path: { es: 'noticias/[slug]' } };

/** RSS de las noticias de un idioma (`/noticias/rss.xml`), o `undefined` si no hay listado en él. */
export function newsFeedPath(locale: Locale): string | undefined {
  const list = routePath(NEWS_ROUTE, locale);
  return list === undefined ? undefined : `${list}rss.xml`;
}
