import { publicFormsEnabled } from '@core/capabilities';
import { site } from '@core/config/site';
import { hasLocale } from '@core/content/localized';
import { defineModule } from '@core/modules';
import { admin } from './admin';
import { events } from './events';
import { bookingRepository } from './repository';
import { bookingRecordSchema } from './schema';

export default defineModule({
  key: 'booking',
  audience: 'public',
  order: 45,
  schema: bookingRecordSchema,
  repository: bookingRepository,
  async isVisible({ locale }) {
    return publicFormsEnabled() && hasLocale(site.title, locale);
  },
  admin,
  events,
});
