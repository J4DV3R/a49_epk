import { inLocale } from '@core/content/localized';
import type { PageView, ViewImage } from '@core/content/view';
import { isItemVisible } from '@core/domain/visibility';
import type { Locale } from '@core/i18n/locales';
import { routePath } from '@core/i18n/routes';
import { GALLERY_ROUTE } from './routes';
import type { Gallery, GalleryItem } from './schema';

/** Galería con sus fotos ya resueltas para una página. */
export interface GalleryPhoto {
  id: string;
  image: ViewImage;
  caption?: string | undefined;
  credit?: string | undefined;
}

/**
 * Una galería se ve si está publicada, tiene título en el idioma y al menos una foto (RF-09:
 * una galería vacía no aparece).
 */
export function visibleGalleries(
  galleries: readonly Gallery[],
  items: readonly GalleryItem[],
  locale: Locale,
): Gallery[] {
  const visible = isItemVisible<Gallery>(locale, (g) => [g.title]);
  const withPhotos = new Set(items.map((item) => item.gallery_id));
  return galleries.filter((g) => visible.isSatisfiedBy(g) && withPhotos.has(g.id));
}

/** Fotos de una galería, en orden, con su alt, pie y crédito. */
export function galleryPhotos(
  gallery: Gallery,
  items: readonly GalleryItem[],
  view: PageView,
  preferredWidth = 1200,
): GalleryPhoto[] {
  return items
    .filter((item) => item.gallery_id === gallery.id)
    .map((item) => {
      const image = view.image(item.media_id, preferredWidth);
      return {
        id: item.id,
        image,
        caption: item.caption ? inLocale(item.caption, view.locale) : undefined,
        credit: image.credit,
      };
    });
}

/** Portada de la galería: su `cover_id` o, si no tiene, la primera foto. */
export function galleryCover(
  gallery: Gallery,
  items: readonly GalleryItem[],
  view: PageView,
  preferredWidth = 800,
): ViewImage | undefined {
  const first = items.find((item) => item.gallery_id === gallery.id);
  return view.maybeImage(gallery.cover_id ?? first?.media_id, preferredWidth);
}

export function galleryPath(gallery: Gallery, locale: Locale): string | undefined {
  return routePath(GALLERY_ROUTE, locale, { slug: gallery.slug });
}
