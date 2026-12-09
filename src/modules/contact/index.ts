import { site } from '@core/config/site';
import { hasLocale } from '@core/content/localized';
import { defineModule } from '@core/modules';
import { admin } from './admin';
import { events } from './events';
import { contactRepository } from './repository';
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
  admin,
  events,
});
