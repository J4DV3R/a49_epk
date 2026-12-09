import type { Repository } from '@core/repo/Repository';
import type { BookingRecord } from './schema';

/** RF-33: las solicitudes de contratación se envían por correo y no se guardan en BD. */
export const bookingRepository: Repository<BookingRecord> = {
  list: async () => [],
  get: async () => null,
  create: async (data) => data,
  update: async (id) => ({ id }),
  delete: async () => undefined,
};
