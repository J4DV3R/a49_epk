import { describe, expect, it, vi } from 'vitest';
import { createIpHasher, dailySalt } from '../ipHash';
import { handle } from '../pipeline';
import { json } from '../responses';
import { ipHashSlot, MemoryRateLimitStore, rateLimit } from './rateLimit';

const hasher = createIpHasher('secreto-de-prueba');

function call(step: ReturnType<typeof rateLimit>, ip: string, now: Date) {
  return handle(
    { request: new Request('https://a49.test/api/x'), clientAddress: ip, now },
    [step],
    () => json({ ok: true }),
  );
}

describe('hash de IP con sal diaria', () => {
  it('no deja la IP en claro y cambia cada día', () => {
    const day1 = new Date('2026-12-08T10:00:00Z');
    const day1Later = new Date('2026-12-08T23:59:59Z');
    const day2 = new Date('2026-12-09T00:00:00Z');
    const hash = hasher('203.0.113.7', day1);
    expect(hash).not.toContain('203');
    expect(hasher('203.0.113.7', day1Later)).toBe(hash);
    expect(hasher('203.0.113.7', day2)).not.toBe(hash);
    expect(hasher('203.0.113.8', day1)).not.toBe(hash);
    expect(dailySalt(day1)).toBe('2026-12-08');
  });

  it('depende del secreto del servidor', () => {
    const now = new Date();
    expect(createIpHasher('otro')('1.1.1.1', now)).not.toBe(hasher('1.1.1.1', now));
    expect(() => createIpHasher('')).toThrow();
  });
});

describe('rateLimit', () => {
  it('deja pasar hasta el límite y después responde 429 con Retry-After', async () => {
    const step = rateLimit({
      bucket: 'prueba',
      limit: 2,
      windowSeconds: 60,
      store: new MemoryRateLimitStore(),
      hasher,
    });
    const now = new Date('2026-12-08T10:00:00Z');
    expect((await call(step, '1.1.1.1', now)).status).toBe(200);
    expect((await call(step, '1.1.1.1', new Date(now.getTime() + 1000))).status).toBe(200);
    const blocked = await call(step, '1.1.1.1', new Date(now.getTime() + 20_000));
    expect(blocked.status).toBe(429);
    expect(await blocked.json()).toEqual({ error: 'rate_limited' });
    expect(blocked.headers.get('Retry-After')).toBe('40');
  });

  it('cuenta por IP y por contador, y se reinicia al acabar la ventana', async () => {
    const store = new MemoryRateLimitStore();
    const options = { limit: 1, windowSeconds: 60, store, hasher };
    const login = rateLimit({ ...options, bucket: 'login' });
    const contact = rateLimit({ ...options, bucket: 'contact' });
    const now = new Date('2026-12-08T10:00:00Z');
    expect((await call(login, '1.1.1.1', now)).status).toBe(200);
    expect((await call(login, '2.2.2.2', now)).status).toBe(200);
    expect((await call(contact, '1.1.1.1', now)).status).toBe(200);
    expect((await call(login, '1.1.1.1', now)).status).toBe(429);
    expect((await call(login, '1.1.1.1', new Date(now.getTime() + 60_000))).status).toBe(200);
  });

  it('guarda el hash de la IP para otros pasos y acepta el almacén de forma perezosa', async () => {
    const factory = vi.fn(() => new MemoryRateLimitStore());
    const step = rateLimit({ bucket: 'b', limit: 5, windowSeconds: 1, store: factory, hasher });
    let seen: string | undefined;
    await handle(
      { request: new Request('https://a49.test/'), clientAddress: '9.9.9.9' },
      [step],
      (ctx) => {
        seen = ipHashSlot.peek(ctx);
        return json({});
      },
    );
    expect(factory).toHaveBeenCalledOnce();
    expect(seen).toBe(hasher('9.9.9.9', new Date()));
  });

  it('rechaza configuraciones sin sentido', () => {
    const store = new MemoryRateLimitStore();
    expect(() => rateLimit({ bucket: 'b', limit: 0, windowSeconds: 1, store, hasher })).toThrow();
    expect(() => rateLimit({ bucket: 'b', limit: 1, windowSeconds: 0, store, hasher })).toThrow();
  });

  it('el almacén en memoria no crece sin límite', async () => {
    const store = new MemoryRateLimitStore({ maxEntries: 2 });
    const now = new Date();
    await store.hit('b', 'a', 1000, now);
    await store.hit('b', 'b', 1000, now);
    await store.hit('b', 'c', 1000, now);
    // "a" fue la más antigua y se descartó: vuelve a empezar en 1.
    expect((await store.hit('b', 'a', 1000, now)).count).toBe(1);
  });
});
