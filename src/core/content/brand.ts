import { site } from '@core/config/site';
import { LOGO_MEDIA_ID, SHARE_IMAGE_MEDIA_ID } from './brandIds';
import { content as defaultContent, type ContentService } from './ContentService';
import { mediaSchema, type Media } from './media';
import { resolveMediaFile } from './mediaFiles';

/**
 * Imágenes de la marca: el logo de la portada (y de las imágenes para compartir de los
 * conciertos) y la imagen para compartir la web. Son elementos de la biblioteca con id fijo, así
 * que se cambian desde el panel con "Sustituir archivo". Si aún no están en la base de datos, se
 * usan los archivos de siempre de `public/`. `/og/logo.jpg` y `/og/web.jpg` (los de `site.ts`) se
 * generan a partir de ellos.
 */

const DEFAULT_LOGO: Media = {
  id: LOGO_MEDIA_ID,
  kind: 'image',
  path: '/img/logo-1080.webp',
  content_type: 'image/webp',
  width: 1080,
  height: 1080,
  alt: { es: site.name },
  variants: [
    { path: '/img/logo-600.webp', width: 600, height: 600 },
    { path: '/img/logo-1080.webp', width: 1080, height: 1080 },
  ],
};

const DEFAULT_SHARE_IMAGE: Media = {
  id: SHARE_IMAGE_MEDIA_ID,
  kind: 'image',
  path: '/og-image.jpg',
  content_type: 'image/jpeg',
  width: site.ogImage.width,
  height: site.ogImage.height,
  alt: site.ogImage.alt,
};

async function brandImage(id: string, fallback: Media, service: ContentService): Promise<Media> {
  const found = await service.get('media', id, mediaSchema);
  return resolveMediaFile(found ?? fallback);
}

/**
 * Si la imagen para compartir es la de siempre (la del logo, `public/og-image.jpg`) y no una
 * subida desde el panel: solo esa lleva el fondo de conejos en `/og/web.jpg`.
 */
export function isDefaultShareImage(image: Media): boolean {
  return image.path === DEFAULT_SHARE_IMAGE.path;
}

/** El logo, ya listo para la web (variantes). */
export function brandLogo(service: ContentService = defaultContent): Promise<Media> {
  return brandImage(LOGO_MEDIA_ID, DEFAULT_LOGO, service);
}

/** La imagen para compartir la web. */
export function brandShareImage(service: ContentService = defaultContent): Promise<Media> {
  return brandImage(SHARE_IMAGE_MEDIA_ID, DEFAULT_SHARE_IMAGE, service);
}
