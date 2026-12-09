import type { Repository } from '@core/repo/Repository';
import type { ContactRecord } from './schema';

/** RF-32: los mensajes de contacto no se guardan en la base de datos. */
export const contactRepository: Repository<ContactRecord> = {
  list: async () => [],
  get: async () => null,
  create: async (data) => data,
  update: async (id) => ({ id }),
  delete: async () => undefined,
};
