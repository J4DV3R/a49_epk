import { isPublished } from '@core/domain/visibility';
import { defineModule } from '@core/modules';
import { admin } from './admin';
import { events } from './events';
import { pressRepository } from './repository';
import { PRESS_ROUTE } from './routes';
import { listPress, pressSchema } from './schema';

export default defineModule({
  key: 'press',
  audience: 'public',
  order: 30,
  schema: pressSchema,
  repository: pressRepository,
  async isVisible() {
    const items = await listPress();
    return items.some((item) => isPublished.isSatisfiedBy(item));
  },
  async pages() {
    return [
      {
        route: PRESS_ROUTE,
        nav: 'ui.nav.press',
        load: () => import('./components/PagePress.astro'),
      },
    ];
  },
  homeSection: { order: 30, load: () => import('./components/HomePress.astro') },
  admin,
  events,
});
