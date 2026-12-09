import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { rateLimits } from '../db/schema';
import { createTestDatabase, type TestDatabase } from '../db/testing';
import { DbRateLimitStore } from './DbRateLimitStore';

let t: TestDatabase;
let store: DbRateLimitStore;

beforeAll(async () => {
  t = await createTestDatabase();
  store = new DbRateLimitStore(() => t.db);
});
afterAll(() => t.close());
beforeEach(() => t.reset());

const at = (seconds: number) => new Date(Date.UTC(2026, 11, 8, 10, 0, seconds));

describe('DbRateLimitStore (tabla rate_limits)', () => {
  it('crea el contador y lo incrementa dentro de la ventana', async () => {
    expect(await store.hit('login', 'hash-a', 60_000, at(0))).toEqual({
      count: 1,
      windowStart: at(0),
    });
    expect(await store.hit('login', 'hash-a', 60_000, at(10))).toEqual({
      count: 2,
      windowStart: at(0),
    });
    expect((await store.hit('login', 'hash-b', 60_000, at(10))).count).toBe(1);
    expect((await store.hit('contact', 'hash-a', 60_000, at(10))).count).toBe(1);
  });

  it('reinicia el contador cuando la ventana termina', async () => {
    await store.hit('login', 'hash-a', 60_000, at(0));
    await store.hit('login', 'hash-a', 60_000, at(30));
    expect(await store.hit('login', 'hash-a', 60_000, at(60))).toEqual({
      count: 1,
      windowStart: at(60),
    });
  });

  it('es atómico con peticiones simultáneas', async () => {
    const hits = await Promise.all(
      Array.from({ length: 10 }, () => store.hit('login', 'hash-a', 60_000, at(0))),
    );
    expect(hits.map((hit) => hit.count).sort((a, b) => a - b)).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8, 9, 10,
    ]);
  });

  it('solo guarda el hash, nunca la IP', async () => {
    await store.hit('login', 'hash-a', 60_000, at(0));
    const rows = await t.db.select().from(rateLimits);
    expect(Object.keys(rows[0] ?? {}).sort()).toEqual([
      'bucket',
      'count',
      'ip_hash',
      'window_start',
    ]);
  });
});
