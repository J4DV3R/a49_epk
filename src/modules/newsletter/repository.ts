import { getMailAdapter } from '@core/adapters/mail';
import { getDb, isDatabaseConfigured } from '@core/db';
import { BadRequestError } from '@core/http/errors';
import type { Repository } from '@core/repo/Repository';
import type { SubscriberView } from './schema';
import { NewsletterService } from './service';

function service(): NewsletterService {
  return new NewsletterService(getDb(), getMailAdapter());
}

/**
 * Repositorio del módulo newsletter para el panel (solo admin).
 * Las altas llegan por doble opt-in en `/api/newsletter`; las bajas desde el panel añaden el
 * correo hasheado a `suppression_list`.
 */
export const newsletterRepository: Repository<SubscriberView> = {
  list: async () => (isDatabaseConfigured() ? service().listSubscribers() : []),
  get: async (id) => (isDatabaseConfigured() ? service().getSubscriber(id) : null),
  create: async () => {
    throw new BadRequestError('double_opt_in_required');
  },
  update: async () => {
    throw new BadRequestError('subscriber_immutable');
  },
  delete: async (id) => {
    if (!isDatabaseConfigured()) return;
    await service().deleteSubscriberById(id);
  },
};
