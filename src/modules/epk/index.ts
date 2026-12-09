import { defineModule } from '@core/modules';
import { admin } from './admin';
import { epkContent, hasEpkContent } from './content';
import { events } from './events';
import { epkAssetsRepository } from './repository';
import { EPK_ROUTE } from './routes';
import { epkAssetSchema } from './schema';

export default defineModule({
  key: 'epk',
  audience: 'public',
  order: 35,
  schema: epkAssetSchema,
  repository: epkAssetsRepository,
  async isVisible({ locale }) {
    return hasEpkContent(await epkContent(locale));
  },
  async pages() {
    return [
      { route: EPK_ROUTE, nav: 'ui.nav.epk', load: () => import('./components/PageEpk.astro') },
    ];
  },
  admin,
  events,
});
