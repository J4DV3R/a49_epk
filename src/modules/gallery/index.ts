import { defineModule } from '@core/modules';
import { admin } from './admin';
import { events } from './events';
import { galleriesRepository } from './repository';
import { GALLERIES_ROUTE, GALLERY_ROUTE } from './routes';
import { gallerySchema, listGalleries, listGalleryItems } from './schema';
import { visibleGalleries } from './view';

async function galleriesIn(locale: Parameters<typeof visibleGalleries>[2]) {
  const [galleries, items] = await Promise.all([listGalleries(), listGalleryItems()]);
  return visibleGalleries(galleries, items, locale);
}

export default defineModule({
  key: 'gallery',
  audience: 'public',
  order: 28,
  schema: gallerySchema,
  repository: galleriesRepository,
  async isVisible({ locale }) {
    return (await galleriesIn(locale)).length > 0;
  },
  async pages({ locale }) {
    const galleries = await galleriesIn(locale);
    return [
      {
        route: GALLERIES_ROUTE,
        nav: 'ui.nav.gallery',
        load: () => import('./components/PageGalleries.astro'),
      },
      ...galleries.map((gallery) => ({
        route: GALLERY_ROUTE,
        params: { slug: gallery.slug },
        data: gallery,
        load: () => import('./components/DetailGallery.astro'),
      })),
    ];
  },
  admin,
  events,
});
