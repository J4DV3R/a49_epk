import { site } from '@core/config/site';
import { hasLocale } from '@core/content/localized';
import { defineModule } from '@core/modules';
import { admin } from './admin';
import { events } from './events';
import { contactRepository } from './repository';
import { CONTACT_ROUTE } from './routes';
import { contactSchema } from './schema';

export default defineModule({
  key: 'contact',
  audience: 'public',
  order: 40,
  schema: contactSchema,
  repository: contactRepository,
  async isVisible({ locale }) {
    return site.social.length > 0 && hasLocale(site.title, locale);
  },
  async pages() {
    return [
      {
        route: CONTACT_ROUTE,
        nav: 'ui.nav.contact',
        load: () => import('./components/PageContact.astro'),
      },
    ];
  },
  admin,
  events,
});
