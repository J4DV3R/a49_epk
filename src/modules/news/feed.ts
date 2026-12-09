import { site } from '@core/config/site';
import { inLocale } from '@core/content/localized';
import type { Locale } from '@core/i18n/locales';
import { routePath } from '@core/i18n/routes';
import { renderRss } from '@core/seo/rss';
import { pageUrl } from '@core/seo/url';
import { uiText } from '@ui/text';
import { NEWS_ROUTE, newsFeedPath } from './routes';
import { listPosts, type Post } from './schema';
import { postDate, postParagraphs, postPath, visiblePosts } from './view';

/** RSS de las noticias de un idioma (RF-10): las visibles, de la más reciente a la más antigua. */
export async function newsRss(
  locale: Locale,
  posts?: readonly Post[],
  now: Date = new Date(),
): Promise<string> {
  const list = routePath(NEWS_ROUTE, locale);
  const self = newsFeedPath(locale);
  const description = inLocale(site.description, locale);
  if (!list || !self || !description) throw new Error(`No hay RSS de noticias en "${locale}"`);
  const items = visiblePosts(posts ?? (await listPosts()), locale, now).flatMap((post) => {
    const title = inLocale(post.title, locale);
    const path = postPath(post, locale);
    if (!title || !path) return [];
    const excerpt = post.excerpt ? inLocale(post.excerpt, locale) : undefined;
    return [
      {
        title,
        link: pageUrl(path),
        description: excerpt ?? postParagraphs(post, locale)[0],
        pubDate: postDate(post),
      },
    ];
  });
  return renderRss({
    title: `${site.name} · ${uiText('ui.nav.news', locale)}`,
    link: pageUrl(list),
    self: pageUrl(self),
    description,
    language: locale,
    items,
  });
}
