import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { settings } from '../db/schema';
import { createTestDatabase, type TestDatabase } from '../db/testing';
import { SettingsRepository } from '../repo/SettingsRepository';
import { EventBus } from './bus';
import type { DeployHook } from './deployHook';
import { PUBLISH_MIN_INTERVAL_MS, PublishService, subscribePublishing } from './publish';
import type { DomainEvents } from './types';

let t: TestDatabase;

beforeAll(async () => {
  t = await createTestDatabase();
});
afterAll(() => t.close());
beforeEach(() => t.reset());

const T0 = new Date('2026-12-08T10:00:00Z');
const after = (seconds: number) => new Date(T0.getTime() + seconds * 1000);

function setup(hook: DeployHook = { trigger: vi.fn(async () => {}) }) {
  let now = T0;
  const store = new SettingsRepository(() => t.db);
  const service = new PublishService({ store, hook, now: () => now, log: vi.fn() });
  return {
    store,
    service,
    hook,
    at(seconds: number) {
      now = after(seconds);
    },
  };
}

async function lastPublishAt() {
  const [row] = await t.db.select().from(settings).where(eq(settings.id, 1));
  return row?.last_publish_at ?? null;
}

describe('PublishService + SettingsRepository (límite de 60 s, R-09)', () => {
  it('publica como mucho una vez cada 60 s', async () => {
    const { service, hook, at } = setup();
    expect(PUBLISH_MIN_INTERVAL_MS).toBe(60_000);

    expect(await service.publish()).toEqual({ status: 'published', at: T0 });
    at(30);
    expect(await service.publish()).toEqual({ status: 'throttled', retryAfterSeconds: 30 });
    at(59.5);
    expect(await service.publish()).toEqual({ status: 'throttled', retryAfterSeconds: 1 });
    at(60);
    expect(await service.publish()).toEqual({ status: 'published', at: after(60) });
    expect(hook.trigger).toHaveBeenCalledTimes(2);
    expect(await lastPublishAt()).toEqual(after(60));
  });

  it('con peticiones simultáneas solo una lanza el despliegue', async () => {
    const { service, hook } = setup();
    const results = await Promise.all([service.publish(), service.publish(), service.publish()]);
    expect(results.filter((result) => result.status === 'published')).toHaveLength(1);
    expect(hook.trigger).toHaveBeenCalledOnce();
  });

  it('si el deploy hook falla, deshace la reserva y se puede reintentar enseguida', async () => {
    const trigger = vi.fn<DeployHook['trigger']>().mockRejectedValueOnce(new Error('HTTP 500'));
    const { service, at } = setup({ trigger });
    expect(await service.publish()).toEqual({ status: 'failed' });
    expect(await lastPublishAt()).toBeNull();
    at(1);
    expect(await service.publish()).toEqual({ status: 'published', at: after(1) });
  });

  it('el fallo del hook devuelve la marca anterior, no la borra', async () => {
    const trigger = vi.fn<DeployHook['trigger']>().mockResolvedValueOnce(undefined);
    const { service, at } = setup({ trigger });
    await service.publish();
    trigger.mockRejectedValueOnce(new Error('HTTP 500'));
    at(90);
    expect(await service.publish()).toEqual({ status: 'failed' });
    expect(await lastPublishAt()).toEqual(T0);
  });

  it('release solo deshace la reserva propia', async () => {
    const { store } = setup();
    await store.tryAcquire(T0, 60_000);
    await store.recordPublished(after(5));
    await store.release(T0, null);
    expect(await lastPublishAt()).toEqual(after(5));
  });

  it('marca los cambios sin publicar y cuándo se podrá volver a publicar', async () => {
    const { service, at } = setup();
    expect(await service.status()).toEqual({
      lastPublishAt: null,
      lastChangeAt: null,
      pendingChanges: false,
      nextPublishAt: null,
    });

    await service.markChanged();
    expect((await service.status()).pendingChanges).toBe(true);

    await service.publish();
    expect(await service.status()).toMatchObject({
      pendingChanges: false,
      nextPublishAt: after(60),
    });

    at(20);
    await service.markChanged();
    expect(await service.publish()).toMatchObject({ status: 'throttled' });
    expect(await service.status()).toMatchObject({
      pendingChanges: true,
      lastChangeAt: after(20),
      nextPublishAt: after(60),
    });

    at(61);
    expect((await service.status()).nextPublishAt).toBeNull();
  });

  it('un commit de media cuenta como publicación y nunca hace retroceder la marca', async () => {
    const { service, store, hook, at } = setup();
    await service.recordCommitPublication();
    at(10);
    expect(await service.publish()).toEqual({ status: 'throttled', retryAfterSeconds: 50 });
    expect(hook.trigger).not.toHaveBeenCalled();

    await store.recordPublished(after(-3600));
    expect(await lastPublishAt()).toEqual(T0);
  });
});

describe('subscribePublishing (bus → publicación)', () => {
  it('guardar contenido marca el cambio y publica, con el límite', async () => {
    const { service, hook, at } = setup();
    const bus = new EventBus<DomainEvents>(vi.fn());
    const requested = vi.fn();
    subscribePublishing(bus, service);
    bus.on('publish.requested', requested);

    await bus.emit('content.saved', {
      entity: 'concerts',
      id: 'c1',
      operation: 'create',
      userId: 'u1',
    });
    expect(hook.trigger).toHaveBeenCalledOnce();
    expect(requested).toHaveBeenCalledWith({ reason: 'content', userId: 'u1' });

    at(10);
    await bus.emit('content.deleted', { entity: 'concerts', id: 'c1' });
    expect(hook.trigger).toHaveBeenCalledOnce();
    expect((await service.status()).pendingChanges).toBe(true);

    at(70);
    await bus.emit('publish.requested', { reason: 'manual', userId: 'u1' });
    expect(hook.trigger).toHaveBeenCalledTimes(2);
    expect((await service.status()).pendingChanges).toBe(false);
  });

  it('media.committed anota la publicación del commit', async () => {
    const { service, hook } = setup();
    const bus = new EventBus<DomainEvents>();
    const unsubscribe = subscribePublishing(bus, service);
    await bus.emit('media.committed', {
      path: 'src/assets/media/2026/abc-x.jpg',
      commit: 'c0ffee',
    });
    expect(await lastPublishAt()).toEqual(T0);
    expect(hook.trigger).not.toHaveBeenCalled();
    unsubscribe();
    expect(bus.listenerCount('content.saved')).toBe(0);
  });
});

describe('SettingsRepository (módulos, RF-44)', () => {
  it('guarda y lee la activación y el orden de los módulos', async () => {
    const repo = new SettingsRepository(() => t.db);
    expect(await repo.load()).toEqual({});
    await repo.saveModuleSettings({ news: { enabled: false }, concerts: { order: 2 } });
    expect(await repo.load()).toEqual({ news: { enabled: false }, concerts: { order: 2 } });
  });

  it('rechaza preferencias mal formadas y, si las hay en la base de datos, las ignora', async () => {
    const repo = new SettingsRepository(() => t.db);
    await expect(
      repo.saveModuleSettings({ news: { enabled: 'no' as unknown as boolean } }),
    ).rejects.toThrow();
    await t.db
      .update(settings)
      .set({ modules: { news: { enabled: 'no' } } as never })
      .where(eq(settings.id, 1));
    expect(await repo.load()).toEqual({});
  });
});
