import { inLocale } from '@core/content/localized';
import { isItemVisible } from '@core/domain/visibility';
import { specification } from '@core/domain/specification';
import type { Locale } from '@core/i18n/locales';
import { routePath } from '@core/i18n/routes';
import { POST_ROUTE } from './routes';
import type { Post } from './schema';

/**
 * Reglas de las noticias en la web: una noticia se ve si está publicada, tiene título y texto en
 * el idioma y su fecha de publicación ya ha llegado (una con fecha futura sale en la
 * reconstrucción diaria de ese día, CU-20).
 */
export function isPostVisible(locale: Locale, now: Date = new Date()) {
  const due = specification<Post>((post) => !post.published_at || post.published_at <= now);
  return isItemVisible<Post>(locale, (post) => [post.title, post.body]).and(due);
}

/** Noticias visibles en un idioma, de la más reciente a la más antigua. */
export function visiblePosts(posts: readonly Post[], locale: Locale, now: Date = new Date()) {
  const visible = isPostVisible(locale, now);
  return posts.filter((post) => visible.isSatisfiedBy(post));
}

/** Página de la noticia en el idioma. */
export function postPath(post: Post, locale: Locale): string | undefined {
  return routePath(POST_ROUTE, locale, { slug: post.slug });
}

/** Párrafos del texto (separados por una línea en blanco); los saltos sueltos se respetan. */
export function postParagraphs(post: Post, locale: Locale): string[] {
  const body = inLocale(post.body, locale) ?? '';
  return body
    .split(/\r?\n\s*\r?\n/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean);
}

/** Fecha de la noticia: la de publicación o, si no la tiene, ninguna. */
export function postDate(post: Post): Date | undefined {
  return post.published_at ?? undefined;
}
