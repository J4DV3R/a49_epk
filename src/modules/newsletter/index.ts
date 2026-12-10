import { publicFormsEnabled } from '@core/capabilities';
import { site } from '@core/config/site';
import { hasLocale } from '@core/content/localized';
import { defineModule } from '@core/modules';
import { admin } from './admin';
import { events } from './events';
import { newsletterRepository } from './repository';
import { subscriberSchema } from './schema';

export default defineModule({
  key: 'newsletter',
  audience: 'public',
  order: 50,
  schema: subscriberSchema,
  repository: newsletterRepository,
  async isVisible({ locale }) {
    return publicFormsEnabled() && hasLocale(site.title, locale);
  },
  admin,
  events,
});
