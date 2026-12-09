import { isItemVisible, isModuleVisible } from '@core/domain/visibility';
import { defineModule } from '@core/modules';
import { admin } from './admin';
import { events } from './events';
import { concertsJsonLd } from './jsonld';
import { concertsRepository } from './repository';
import { CONCERT_ROUTE, CONCERTS_ROUTE } from './routes';
import { concertSchema, listConcerts, type Concert } from './schema';

export default defineModule({
  key: 'concerts',
  audience: 'public',
  order: 20,
  schema: concertSchema,
  repository: concertsRepository,
  async isVisible({ locale }) {
    const items = await listConcerts();
    return isModuleVisible({
      items,
      item: isItemVisible<Concert>(locale, (c) => [c.name]),
    });
  },
  async pages({ locale }) {
    const concerts = (await listConcerts()).filter((c) =>
      isItemVisible<Concert>(locale, (item) => [item.name]).isSatisfiedBy(c),
    );
    return [
      {
        route: CONCERTS_ROUTE,
        nav: 'ui.nav.concerts',
        load: () => import('./components/PageConcerts.astro'),
      },
      ...concerts.map((concert) => ({
        route: CONCERT_ROUTE,
        params: { slug: concert.slug },
        data: concert,
        load: () => import('./components/DetailConcert.astro'),
      })),
    ];
  },
  homeSection: { order: 20, load: () => import('./components/HomeFeatured.astro') },
  feeds: [{ type: 'ics', path: { es: 'conciertos.ics' } }],
  jsonld: ({ locale }) => concertsJsonLd(locale),
  admin,
  events,
});
