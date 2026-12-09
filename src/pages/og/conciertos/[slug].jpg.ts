import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { APIRoute, GetStaticPaths } from 'astro';
import { pageView } from '@core/content/view';
import { isItemVisible } from '@core/domain/visibility';
import { DEFAULT_LOCALE } from '@core/i18n/locales';
import { concertOgImage } from '@core/seo/og-image';
import { listConcerts, type Concert } from '@modules/concerts/schema';
import { concertPoster } from '@modules/concerts/view';

/**
 * Imagen OG de cada concierto publicado con cartel (RF-41): `/og/conciertos/<slug>.jpg`. Se genera
 * en el build a partir del cartel y del logo de `public/` (el build corre en la raíz del repo).
 */
const readPublic = (path: string) => readFile(join(process.cwd(), 'public', path));

export const getStaticPaths = (async () => {
  const view = await pageView(DEFAULT_LOCALE);
  const visible = isItemVisible<Concert>(DEFAULT_LOCALE, (c) => [c.name]);
  return (await listConcerts()).flatMap((concert) => {
    const poster = visible.isSatisfiedBy(concert) ? concertPoster(concert, view) : undefined;
    return poster ? [{ params: { slug: concert.slug }, props: { poster: poster.href } }] : [];
  });
}) satisfies GetStaticPaths;

interface Props {
  poster: string;
}

export const GET: APIRoute<Props> = async ({ props }) => {
  const [poster, logo] = await Promise.all([
    readPublic(props.poster),
    readPublic('/img/logo-1080.webp'),
  ]);
  return new Response(new Uint8Array(await concertOgImage(poster, logo)), {
    headers: { 'Content-Type': 'image/jpeg' },
  });
};
