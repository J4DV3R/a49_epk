import type { Locale } from '@core/i18n/locales';
import { routePath, type PageRoute } from '@core/i18n/routes';

/** Noticias (WP9): listado y noticia. Con slug en inglés (WP10), pero sin `content` solo existe en español. */
export const NEWS_ROUTE: PageRoute = { name: 'news', path: { es: 'noticias', en: 'news' } };
export const POST_ROUTE: PageRoute = {
  name: 'post',
  path: { es: 'noticias/[slug]', en: 'news/[slug]' },
};

/** RSS de las noticias de un idioma (`/noticias/rss.xml`), o `undefined` si no hay listado en él. */
export function newsFeedPath(locale: Locale): string | undefined {
  const list = routePath(NEWS_ROUTE, locale);
  return list === undefined ? undefined : `${list}rss.xml`;
}
