import { inLocale } from '@core/content/localized';
import type { PageView } from '@core/content/view';
import { cleanYoutubeUrl, parseYoutubeId } from '@core/content/youtube';
import { formatDate } from '@core/domain/dates';
import { isPublished } from '@core/domain/visibility';
import type { Press } from './schema';

/** Mención de prensa lista para pintar (`Mention.astro`), en el idioma de la vista. */
export function mentionView(item: Press, view: PageView) {
  const { locale } = view;
  return {
    id: item.id,
    outlet: item.outlet,
    title: item.title,
    subtitle: item.subtitle ?? undefined,
    href: cleanYoutubeUrl(item.url) ?? item.url,
    youtubeId: parseYoutubeId(item.url),
    citeLabel: `${item.outlet}, ${item.title}`,
    date: item.published_on
      ? { iso: item.published_on, label: formatDate(item.published_on, locale, 'long') }
      : undefined,
    quote: item.quote ? inLocale(item.quote, locale) : undefined,
    photo: view.maybeImage(item.photo_id, 1200),
  };
}

export type MentionView = ReturnType<typeof mentionView>;

/** Menciones publicadas, en su orden. */
export function publishedMentions(press: readonly Press[]): Press[] {
  return press
    .filter((item) => isPublished.isSatisfiedBy(item))
    .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
}
