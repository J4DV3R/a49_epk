import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { APIRoute, GetStaticPaths } from 'astro';
import { brandLogo } from '@core/content/brand';
import { mediaSource } from '@core/content/mediaFiles';
import { pageView } from '@core/content/view';
import { isItemVisible } from '@core/domain/visibility';
import { DEFAULT_LOCALE } from '@core/i18n/locales';
import { concertOgImage } from '@core/seo/og-image';
import { PATTERN_PATH } from '@core/seo/og-pattern';
import { listConcerts, type Concert } from '@modules/concerts/schema';
import { concertPoster } from '@modules/concerts/view';

/**
 * Imagen OG de cada concierto publicado con cartel (RF-41): `/og/conciertos/<slug>.jpg`. Se genera
 * en el build a partir del archivo original del cartel (de `public/` o subido desde el panel) y
 * del logo de la biblioteca, con el fondo de conejos (el build corre en la raíz del repo).
 */
const readRepo = (path: string) => {
  if (path.includes('..')) throw new Error(`Ruta no válida: "${path}"`);
  return readFile(join(process.cwd(), path));
};

export const getStaticPaths = (async () => {
  const view = await pageView(DEFAULT_LOCALE);
  const visible = isItemVisible<Concert>(DEFAULT_LOCALE, (c) => [c.name]);
  return (await listConcerts()).flatMap((concert) => {
    const poster = visible.isSatisfiedBy(concert) ? concertPoster(concert, view) : undefined;
    return poster ? [{ params: { slug: concert.slug }, props: { poster: poster.source } }] : [];
  });
}) satisfies GetStaticPaths;

interface Props {
  poster: string;
}

export const GET: APIRoute<Props> = async ({ props }) => {
  const [poster, logo, pattern] = await Promise.all([
    readRepo(props.poster),
    brandLogo().then((image) => readRepo(mediaSource(image))),
    readRepo(PATTERN_PATH),
  ]);
  return new Response(new Uint8Array(await concertOgImage(poster, logo, pattern)), {
    headers: { 'Content-Type': 'image/jpeg' },
  });
};
