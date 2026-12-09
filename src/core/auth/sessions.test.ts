import { randomBytes } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { users } from '@core/db/schema';
import { createTestDatabase, type TestDatabase } from '@core/db/testing';
import type { PipelineContext } from '@core/http/pipeline';
import { auth } from '@core/http/steps/auth';
import {
  buildClearSessionCookie,
  buildSessionCookie,
  DbSessionResolver,
  PENDING_2FA_TTL_MS,
  readSessionCookie,
  SESSION_COOKIE_NAME,
  SESSION_IDLE_TIMEOUT_MS,
  SESSION_MAX_LIFETIME_MS,
  SessionService,
} from './sessions';

let t: TestDatabase;

beforeAll(async () => {
  t = await createTestDatabase();
});
afterAll(() => t.close());
beforeEach(() => t.reset());

async function seedUser(email = 'admin@a49.test') {
  const [user] = await t.db
    .insert(users)
    .values({
      email,
      name: 'Admin',
      role: 'admin',
      password_hash: 'hash',
      totp_secret_enc: 'enc',
    })
    .returning();
  if (!user) throw new Error('expected user');
  return user;
}

describe('sesiones y cookie __Host-a49_session', () => {
  it('genera atributos exactos de cookie __Host-a49_session y los parsea', () => {
    const cookie = buildSessionCookie('tok123', 600);
    expect(cookie).toBe(
      `${SESSION_COOKIE_NAME}=tok123; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=600`,
    );
    expect(cookie).not.toMatch(/\bDomain=/i);

    const cleared = buildClearSessionCookie();
    expect(cleared).toBe(
      `${SESSION_COOKIE_NAME}=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0`,
    );

    const req = new Request('https://a49.test/admin', {
      headers: { cookie: `otro=1; ${SESSION_COOKIE_NAME}=tok123; otro2=2` },
    });
    expect(readSessionCookie(req)).toBe('tok123');
    expect(readSessionCookie(new Request('https://a49.test/'))).toBeNull();
    void randomBytes;
  });

  it('pending_2fa caduca a los 10 min, no sirve fuera de 2fa y rota al promoverse', async () => {
    const user = await seedUser();
    const service = new SessionService(t.db);
    const resolver = new DbSessionResolver(service);
    const t0 = new Date('2026-12-09T10:00:00Z');

    const pending = await service.createPending2fa(
      user.id,
      { uaSummary: 'Chrome / Windows', ipHash: 'ip1' },
      t0,
    );

    // En ruta normal (allowPending2fa = false) falla con 401
    const ctxNormal = {
      request: new Request('https://a49.test/api/admin/users', {
        headers: { cookie: `${SESSION_COOKIE_NAME}=${pending.rawToken}` },
      }),
      url: new URL('https://a49.test/api/admin/users'),
      method: 'GET',
      clientAddress: '127.0.0.1',
      astro: undefined,
      now: t0,
      body: async () => undefined,
      state: new Map(),
    } satisfies PipelineContext;

    await expect(auth(resolver)(ctxNormal, async () => new Response('ok'))).rejects.toMatchObject({
      status: 401,
    });
    await expect(
      auth(resolver, { allowPending2fa: true })(ctxNormal, async () => new Response('ok')),
    ).resolves.toHaveProperty('status', 200);

    // Caducada a los 10 min + 1 ms
    expect(
      await service.resolve(pending.rawToken, new Date(t0.getTime() + PENDING_2FA_TTL_MS + 1)),
    ).toBeNull();

    // Promoción a active rota id, token y csrf_token
    const t1 = new Date(t0.getTime() + 5_000);
    const active = await service.promoteToActive(
      pending.id,
      { uaSummary: 'Chrome / Windows', ipHash: 'ip1' },
      t1,
    );
    expect(active.id).not.toBe(pending.id);
    expect(active.rawToken).not.toBe(pending.rawToken);
    expect(active.csrfToken).not.toBe(pending.csrfToken);

    // El token anterior deja de servir en el acto; un segundo intento de promover falla
    expect(await service.resolve(pending.rawToken, t1)).toBeNull();
    await expect(
      service.promoteToActive(pending.id, { uaSummary: 'Chrome / Windows', ipHash: 'ip1' }, t1),
    ).rejects.toMatchObject({ status: 401 });

    // El nuevo token sí resuelve sesión active
    const resolved = await service.resolve(active.rawToken, t1);
    expect(resolved?.state).toBe('active');
    expect(resolved?.sessionId).toBe(active.id);
  });

  it('caduca a las 12 h de inactividad y a los 7 días como máximo, y es revocable', async () => {
    const user = await seedUser('editor@a49.test');
    const service = new SessionService(t.db);
    const t0 = new Date('2026-12-09T08:00:00Z');
    const created = await service.createActive(
      user.id,
      { uaSummary: 'Firefox / Linux', ipHash: null },
      t0,
    );

    // Actividad a las 6 h refresca la inactividad
    const t6h = new Date(t0.getTime() + 6 * 60 * 60 * 1000);
    expect(await service.resolve(created.rawToken, t6h)).not.toBeNull();

    // Sin actividad durante >12 h desde t6h -> caduca
    const tIdle = new Date(t6h.getTime() + SESSION_IDLE_TIMEOUT_MS + 1);
    expect(await service.resolve(created.rawToken, tIdle)).toBeNull();

    // Sesión activa renovada cada 8 h (dentro del límite de 12 h) muere al llegar a 7 días
    const s2 = await service.createActive(
      user.id,
      { uaSummary: 'Safari / macOS', ipHash: null },
      t0,
    );
    for (let hour = 8; hour < 7 * 24; hour += 8) {
      const check = new Date(t0.getTime() + hour * 60 * 60 * 1000);
      expect(await service.resolve(s2.rawToken, check)).not.toBeNull();
    }
    expect(
      await service.resolve(s2.rawToken, new Date(t0.getTime() + SESSION_MAX_LIFETIME_MS)),
    ).toBeNull();

    // Revocación inmediata
    const s3 = await service.createActive(
      user.id,
      { uaSummary: 'Edge / Windows', ipHash: null },
      t0,
    );
    expect(await service.revoke(s3.id, user.id, t0)).toBe(true);
    expect(await service.resolve(s3.rawToken, t0)).toBeNull();
  });
});
