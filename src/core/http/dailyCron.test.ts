import type { APIContext } from 'astro';
import { describe, expect, it, vi } from 'vitest';
import { createDailyCronHandler } from '../../pages/api/cron/daily';

/** Hito 2: con el backend apagado, el cron diario solo relanza la publicación. */
const url = new URL('https://a49.test/api/cron/daily');
const call = (handler: ReturnType<typeof createDailyCronHandler>, auth?: string) =>
  handler({
    request: new Request(url, { headers: auth ? { authorization: auth } : {} }),
    url,
    clientAddress: '127.0.0.1',
    params: {},
    locals: { principal: null },
  } as unknown as APIContext);

describe('cron diario con el backend apagado', () => {
  it('relanza la publicación sin tocar la base de datos', async () => {
    const rebuild = vi.fn(async () => 'triggered' as const);
    const getDb = vi.fn(() => {
      throw new Error('no debe usarse la base de datos');
    });
    const publish = vi.fn();
    const handler = createDailyCronHandler({
      getSecret: () => 'secreto',
      backendEnabled: () => false,
      rebuild,
      getDb,
      publish,
    });

    const response = await call(handler, 'Bearer secreto');
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true, purged: [], publish: 'triggered' });
    expect(rebuild).toHaveBeenCalledOnce();
    expect(getDb).not.toHaveBeenCalled();
    expect(publish).not.toHaveBeenCalled();
  });

  it('sigue exigiendo CRON_SECRET: sin él o con otro, no relanza nada', async () => {
    const rebuild = vi.fn(async () => 'triggered' as const);
    const handler = createDailyCronHandler({
      getSecret: () => 'secreto',
      backendEnabled: () => false,
      rebuild,
    });
    expect((await call(handler)).status).toBe(401);
    expect((await call(handler, 'Bearer otro')).status).toBe(401);

    const unconfigured = createDailyCronHandler({
      getSecret: () => '',
      backendEnabled: () => false,
      rebuild,
    });
    expect((await call(unconfigured, 'Bearer ')).status).toBe(503);
    expect(rebuild).not.toHaveBeenCalled();
  });
});
