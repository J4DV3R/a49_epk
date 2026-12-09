import { isItemVisible, isModuleVisible } from '@core/domain/visibility';
import { defineModule } from '@core/modules';
import { admin } from './admin';
import { events } from './events';
import { membersJsonLdInputs } from './jsonld';
import { membersRepository } from './repository';
import { BAND_ROUTE } from './routes';
import { listMembers, memberSchema, type Member } from './schema';

export default defineModule({
  key: 'members',
  audience: 'public',
  order: 10,
  schema: memberSchema,
  repository: membersRepository,
  async isVisible({ locale }) {
    const items = await listMembers();
    return isModuleVisible({
      items,
      item: isItemVisible<Member>(locale, (m) => [m.role]),
    });
  },
  async jsonld({ locale }) {
    const people = await membersJsonLdInputs(locale);
    return people.map((p) => ({ '@type': 'Person', ...p }));
  },
  async pages() {
    return [
      {
        route: BAND_ROUTE,
        nav: 'ui.nav.band',
        load: () => import('./components/PageBand.astro'),
      },
    ];
  },
  homeSection: { order: 10, load: () => import('./components/HomeBand.astro') },
  admin,
  events,
});
