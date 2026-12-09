import { and, eq } from 'drizzle-orm';
import { getMailAdapter } from '@core/adapters/mail';
import { getCapabilities } from '@core/capabilities';
import { site } from '@core/config/site';
import { inLocale } from '@core/content/localized';
import { getDb, isDatabaseConfigured } from '@core/db';
import { posts } from '@core/db/schema';
import type { DomainEvents } from '@core/events/types';
import { t } from '@core/i18n';
import { LOCALES, type Locale } from '@core/i18n/locales';
import type { ModuleEventHandler } from '@core/modules';
import { NewsletterService } from './service';

/**
 * Suscriptor de `news.published` (CU-16): cuando se publica una noticia y `capabilities.mail`
 * está activo, envía un aviso a los suscriptores confirmados en su idioma disponible.
 */
export async function handleNewsPublished(
  payload: DomainEvents['news.published'],
  deps: {
    db?: ReturnType<typeof getDb>;
    mail?: ReturnType<typeof getMailAdapter>;
    origin?: string;
  } = {},
): Promise<void> {
  if (!getCapabilities().mail) return;
  const db = deps.db ?? (isDatabaseConfigured() ? getDb() : null);
  if (!db) return;

  const [post] = await db
    .select()
    .from(posts)
    .where(and(eq(posts.id, payload.id), eq(posts.status, 'published')))
    .limit(1);
  if (!post) return;

  const mail = deps.mail ?? getMailAdapter();
  const origin = (deps.origin ?? site.url).replace(/\/$/, '');
  const service = new NewsletterService(db, mail);

  for (const locale of LOCALES) {
    const title = inLocale(post.title, locale);
    const bodyText = inLocale(post.excerpt ?? post.body, locale) ?? inLocale(post.body, locale);
    if (!title || !bodyText) continue;

    const newsUrl =
      locale === 'es'
        ? `${origin}/noticias/${post.slug}`
        : `${origin}/${locale}/noticias/${post.slug}`;
    const subject = t('newsletter.mail.newsSubject', locale as Locale, { title });
    const body = t('newsletter.mail.newsBody', locale as Locale, {
      title,
      summary: bodyText,
      url: newsUrl,
    });
    await service.sendAnnouncement({ subject, body, locale }, origin);
  }
}

export const events: Readonly<Record<string, ModuleEventHandler>> = {
  'news.published': (payload) => handleNewsPublished(payload as DomainEvents['news.published']),
};
