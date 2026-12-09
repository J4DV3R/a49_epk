import { describe, expect, it, vi } from 'vitest';
import type { AnyModule } from '@core/modules';
import { EventBus, subscribeModuleEvents } from './bus';
import { NullDeployHook, VercelDeployHook } from './deployHook';
import { DOMAIN_EVENTS, isDomainEventName, type DomainEvents } from './types';

const saved: DomainEvents['content.saved'] = { entity: 'concerts', id: 'c1', operation: 'create' };

describe('EventBus (Observer)', () => {
  it('avisa a los suscriptores en orden y espera a los asíncronos', async () => {
    const bus = new EventBus();
    const calls: string[] = [];
    bus.on('content.saved', async (payload) => {
      await new Promise((resolve) => setTimeout(resolve, 5));
      calls.push(`a:${payload.id}`);
    });
    bus.on('content.saved', (payload) => {
      calls.push(`b:${payload.id}`);
    });
    const result = await bus.emit('content.saved', saved);
    expect(calls).toEqual(['a:c1', 'b:c1']);
    expect(result).toEqual({ handled: 2, errors: [] });
  });

  it('un suscriptor que falla no impide los demás y queda en el log', async () => {
    const log = vi.fn();
    const bus = new EventBus(log);
    const after = vi.fn();
    const boom = new Error('fallo');
    bus.on('content.saved', () => {
      throw boom;
    });
    bus.on('content.saved', after);
    const result = await bus.emit('content.saved', saved);
    expect(after).toHaveBeenCalledWith(saved);
    expect(result).toEqual({ handled: 2, errors: [boom] });
    expect(log).toHaveBeenCalledWith('[events] falló un suscriptor de "content.saved"', boom);
  });

  it('permite darse de baja y contar suscriptores', async () => {
    const bus = new EventBus();
    const handler = vi.fn();
    const unsubscribe = bus.on('news.published', handler);
    bus.on('news.published', handler);
    expect(bus.listenerCount('news.published')).toBe(2);
    unsubscribe();
    expect(bus.listenerCount('news.published')).toBe(1);
    bus.off('news.published', handler);
    expect(bus.listenerCount('news.published')).toBe(0);
    expect(await bus.emit('news.published', { id: 'p1', slug: 'x' })).toEqual({
      handled: 0,
      errors: [],
    });
    expect(handler).not.toHaveBeenCalled();
  });

  it('un suscriptor que se da de baja durante el aviso no altera ese aviso', async () => {
    const bus = new EventBus();
    const second = vi.fn();
    const unsubscribeSecond: () => void = bus.on('content.deleted', () => unsubscribeSecond());
    bus.on('content.deleted', second);
    await bus.emit('content.deleted', { entity: 'posts', id: 'p1' });
    expect(second).toHaveBeenCalledOnce();
  });
});

describe('subscribeModuleEvents', () => {
  const moduleWith = (key: string, events: AnyModule['events']) =>
    ({ key, events }) as unknown as AnyModule;

  it('suscribe los eventos que declaran los módulos y los da de baja juntos', async () => {
    const bus = new EventBus();
    const onSaved = vi.fn();
    const onPublished = vi.fn();
    const unsubscribe = subscribeModuleEvents(bus, [
      moduleWith('concerts', { 'content.saved': onSaved }),
      moduleWith('news', { 'news.published': onPublished }),
      moduleWith('press', undefined),
    ]);
    await bus.emit('content.saved', saved);
    expect(onSaved).toHaveBeenCalledWith(saved);
    unsubscribe();
    expect(bus.listenerCount('content.saved')).toBe(0);
    expect(bus.listenerCount('news.published')).toBe(0);
  });

  it('un evento desconocido es un error al arrancar', () => {
    expect(() =>
      subscribeModuleEvents(new EventBus(), [moduleWith('news', { 'news.publicada': vi.fn() })]),
    ).toThrow(/news.*news\.publicada/);
  });

  it('la lista de eventos es la del tipo DomainEvents', () => {
    expect(DOMAIN_EVENTS).toContain('media.committed');
    expect(isDomainEventName('publish.requested')).toBe(true);
    expect(isDomainEventName('toString')).toBe(false);
  });
});

describe('deploy hook', () => {
  const HOOK = 'https://api.vercel.com/v1/integrations/deploy/prj_x/SECRETO';

  it('lanza el despliegue con un POST a la URL del hook', async () => {
    const fetch = vi.fn(async () => new Response('{}', { status: 201 }));
    await new VercelDeployHook(HOOK, fetch).trigger();
    expect(fetch).toHaveBeenCalledWith(HOOK, { method: 'POST' });
  });

  it('si Vercel responde con error, lanza sin revelar la URL', async () => {
    const fetch = vi.fn(async () => new Response('', { status: 429 }));
    const error = await new VercelDeployHook(HOOK, fetch).trigger().catch((e: unknown) => e);
    expect(error).toBeInstanceOf(Error);
    expect((error as Error).message).toBe('El deploy hook respondió HTTP 429');
    expect((error as Error).message).not.toContain('SECRETO');
  });

  it('solo admite URLs https', () => {
    expect(() => new VercelDeployHook('http://api.vercel.com/x')).toThrow();
  });

  it('sin hook configurado no despliega y lo deja en el log', async () => {
    const log = vi.fn();
    await new NullDeployHook(log).trigger();
    expect(log).toHaveBeenCalledOnce();
  });
});
