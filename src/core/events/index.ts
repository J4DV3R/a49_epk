import { VERCEL_DEPLOY_HOOK_URL } from 'astro:env/server';
import { handleNewsPublished } from '../../modules/newsletter/events';
import { getMailAdapter } from '../adapters/mail';
import { DbAuditSink } from '../auth/audit';
import { subscribeSecurityNotifications } from '../auth/notifications';
import { getDb } from '../db';
import { SettingsRepository } from '../repo/SettingsRepository';
import { EventBus } from './bus';
import { NullDeployHook, VercelDeployHook, type DeployHook } from './deployHook';
import { PublishService, subscribePublishing } from './publish';
import type { DomainEvents } from './types';

export type { DomainEventName, DomainEvents } from './types';
export { EventBus, subscribeModuleEvents, type EmitResult, type EventHandler } from './bus';
export { PublishService, PUBLISH_MIN_INTERVAL_MS, type PublishResult } from './publish';

/**
 * Composición del servidor (Singleton perezoso): un bus por instancia de función, con la
 * publicación ya suscrita. WP4 añade la auditoría y WP8 la newsletter; los módulos se suscriben
 * con `subscribeModuleEvents(bus, registry.list())`.
 */
let bus: EventBus<DomainEvents> | undefined;
let publishService: PublishService | undefined;

function createDeployHook(): DeployHook {
  return VERCEL_DEPLOY_HOOK_URL
    ? new VercelDeployHook(VERCEL_DEPLOY_HOOK_URL)
    : new NullDeployHook();
}

export function getPublishService(): PublishService {
  publishService ??= new PublishService({
    store: new SettingsRepository(getDb),
    hook: createDeployHook(),
  });
  return publishService;
}

export function getEventBus(): EventBus<DomainEvents> {
  if (!bus) {
    bus = new EventBus<DomainEvents>();
    subscribePublishing(bus, getPublishService());
    subscribeSecurityNotifications(bus, {
      mail: getMailAdapter,
      auditSink: new DbAuditSink(getDb),
    });
    bus.on('news.published', (payload) => handleNewsPublished(payload));
  }
  return bus;
}
