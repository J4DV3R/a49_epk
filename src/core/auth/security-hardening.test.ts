import { randomBytes } from 'node:crypto';
import type { APIContext, APIRoute } from 'astro';
import { eq } from 'drizzle-orm';
import { Secret, TOTP } from 'otpauth';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryMailAdapter, setMailAdapter } from '@core/adapters/mail';
import { MemoryStorage, setStorageAdapter, UPLOAD_CHUNK_BYTES } from '@core/adapters/storage';
import { setAuthRuntime } from '@core/auth';
import { DbAuditSink } from '@core/auth/audit';
import { acceptInviteSchema } from '@core/auth/schemas';
import { SESSION_COOKIE_NAME } from '@core/auth/sessions';
import { generateTotpSetup, TOTP_ISSUER } from '@core/auth/totp';
import { MAX_OPEN_UPLOADS_PER_USER } from '@core/content/chunkedUpload';
import { sitePathSchema } from '@core/content/fields';
import { createMedia } from '@core/content/mediaUpload';
import type { Database } from '@core/db/client';
import { auditLog, rateLimits, uploadChunks, uploads } from '@core/db/schema';
import { createTestDatabase, type TestDatabase } from '@core/db/testing';
import { EventBus } from '@core/events/bus';
import { NullDeployHook } from '@core/events/deployHook';
import { PublishService } from '@core/events/publish';
import type { DomainEvents } from '@core/events/types';
import { createIpHasher } from '@core/http/ipHash';
import { errorResponse } from '@core/http/responses';
import { MemoryRateLimitStore } from '@core/http/steps/rateLimit';
import { RETENTION_STRATEGIES, runRetentionPurges } from '@core/privacy/retention';
import { SettingsRepository } from '@core/repo/SettingsRepository';
import * as accountDeleteRoute from '../../pages/api/account/index';
import * as adminModulesRoute from '../../pages/api/admin/modules';
import * as uploadCompleteRoute from '../../pages/api/admin/uploads/[id]/complete';
import * as uploadChunkRoute from '../../pages/api/admin/uploads/[id]/[index]';
import * as uploadCancelRoute from '../../pages/api/admin/uploads/[id]/index';
import * as uploadsStartRoute from '../../pages/api/admin/uploads/index';
import * as adminUsersRoute from '../../pages/api/admin/users/index';
import * as auth2faRoute from '../../pages/api/auth/2fa';
import * as authInviteAcceptRoute from '../../pages/api/auth/invite/accept';
import * as authLoginRoute from '../../pages/api/auth/login';
import { createDailyCronHandler } from '../../pages/api/cron/daily';
import { bootstrapAdmin } from '../../../scripts/admin-bootstrap';

const ORIGIN = 'https://a49.test';
const KEY = randomBytes(32);

let t: TestDatabase;
let storage: MemoryStorage;
let rateStore: MemoryRateLimitStore;

vi.mock('@core/db', () => ({
  isDatabaseConfigured: () => true,
  getDb: (): Database => t.db,
}));

function currentTotp(secretBase32: string, now = new Date()): string {
  return new TOTP({
    issuer: TOTP_ISSUER,
    label: 'test',
    algorithm: 'SHA1',
    digits: 6,
    period: 30,
    secret: Secret.fromBase32(secretBase32),
  }).generate({ timestamp: now.getTime() });
}

function pdf(bytes: number): Uint8Array {
  const buf = new Uint8Array(bytes);
  buf.set(new TextEncoder().encode('%PDF-1.7\n'), 0);
  return buf;
}

async function callRoute(
  handler: APIRoute,
  path: string,
  options: {
    method?: string;
    body?: unknown;
    formData?: FormData;
    cookie?: string;
    csrfToken?: string;
    params?: Record<string, string>;
    ip?: string;
    now?: Date;
  } = {},
): Promise<Response> {
  const method = options.method ?? 'POST';
  const headers = new Headers();
  if (options.cookie) headers.set('cookie', `${SESSION_COOKIE_NAME}=${options.cookie}`);
  if (options.csrfToken) headers.set('X-CSRF-Token', options.csrfToken);
  if (method !== 'GET') {
    headers.set('origin', ORIGIN);
    headers.set('sec-fetch-site', 'same-origin');
  }
  let bodyInit: BodyInit | undefined;
  if (options.formData) {
    bodyInit = options.formData;
  } else if (options.body !== undefined) {
    headers.set('content-type', 'application/json');
    bodyInit = JSON.stringify(options.body);
  }
  const url = new URL(`${ORIGIN}${path}`);
  return handler({
    request: new Request(url, { method, headers, ...(bodyInit ? { body: bodyInit } : {}) }),
    url,
    clientAddress: options.ip ?? '198.51.100.77',
    params: options.params ?? {},
    locals: { principal: null },
  } as unknown as APIContext);
}

async function setupAdminSession(email = 'admin@a49.test') {
  const boot = await bootstrapAdmin(t.db, { email, name: 'Admin' });
  const totp = generateTotpSetup(email);
  const res = await callRoute(authInviteAcceptRoute.POST, '/api/auth/invite/accept', {
    body: {
      token: boot.token,
      password: 'clave-admin-segura-2026',
      totpSecret: totp.secretBase32,
      totpCode: currentTotp(totp.secretBase32),
    },
  });
  expect(res.status).toBe(201);
  const data = (await res.json()) as { csrf_token: string };
  const cookieRaw = res.headers.get('Set-Cookie') ?? '';
  const cookie = cookieRaw.split(';')[0]?.slice(`${SESSION_COOKIE_NAME}=`.length) ?? '';
  return { cookie, csrfToken: data.csrf_token, totpSecret: totp.secretBase32, email };
}

beforeAll(async () => {
  t = await createTestDatabase();
});
afterAll(() => t.close());

beforeEach(async () => {
  await t.reset();
  storage = new MemoryStorage();
  rateStore = new MemoryRateLimitStore();
  setStorageAdapter(storage);
  setMailAdapter(new MemoryMailAdapter());
  const bus = new EventBus<DomainEvents>();
  const publishService = new PublishService({
    store: new SettingsRepository(() => t.db),
    hook: new NullDeployHook(),
  });
  setAuthRuntime({
    db: () => t.db,
    encryptionKey: () => KEY,
    auditSink: new DbAuditSink(() => t.db),
    eventBus: () => bus,
    publishService: () => publishService,
    rateLimitStore: () => rateStore,
    ipHasher: createIpHasher('test-hardening-ip-secret'),
    checkPwned: false,
  });
});

afterEach(() => {
  setAuthRuntime(undefined);
  setStorageAdapter(undefined);
  setMailAdapter(undefined);
});

describe('endurecimiento de seguridad (auditoría 2026-12-12/15)', () => {
  it('limita subidas abiertas por usuario, permite cancelar y evita duplicados en complete concurrente', async () => {
    const admin = await setupAdminSession();
    const open = (name: string, size = UPLOAD_CHUNK_BYTES + 100) =>
      callRoute(uploadsStartRoute.POST, '/api/admin/uploads', {
        cookie: admin.cookie,
        csrfToken: admin.csrfToken,
        body: {
          filename: name,
          content_type: 'application/pdf',
          size,
          fields: { kind: 'document', version: '1' },
        },
      });

    const ids: string[] = [];
    for (let i = 0; i < MAX_OPEN_UPLOADS_PER_USER; i++) {
      const r = await open(`doc-${i}.pdf`);
      expect(r.status).toBe(201);
      ids.push(((await r.json()) as { upload: { id: string } }).upload.id);
    }

    // Al superar MAX_OPEN_UPLOADS_PER_USER responde 429
    const blocked = await open('extra.pdf');
    expect(blocked.status).toBe(429);

    // Subir un trozo y cancelar con DELETE limpia uploads y upload_chunks
    const fd0 = new FormData();
    fd0.set('chunk', new Blob([new Uint8Array(pdf(UPLOAD_CHUNK_BYTES))]), '0.part');
    expect(
      (
        await callRoute(uploadChunkRoute.POST, `/api/admin/uploads/${ids[0]}/0`, {
          cookie: admin.cookie,
          csrfToken: admin.csrfToken,
          params: { id: ids[0] ?? '', index: '0' },
          formData: fd0,
        })
      ).status,
    ).toBe(204);
    expect(await t.db.select().from(uploadChunks)).toHaveLength(1);

    const cancelled = await callRoute(uploadCancelRoute.DELETE, `/api/admin/uploads/${ids[0]}`, {
      method: 'DELETE',
      cookie: admin.cookie,
      csrfToken: admin.csrfToken,
      params: { id: ids[0] ?? '' },
    });
    expect(cancelled.status).toBe(204);
    expect(await t.db.select().from(uploadChunks)).toHaveLength(0);

    // Completar ids[1] de forma concurrente: uno crea el archivo (201) y el otro da 409/404 sin duplicar
    const data = pdf(UPLOAD_CHUNK_BYTES + 100);
    const p0 = new FormData();
    p0.set('chunk', new Blob([new Uint8Array(data.slice(0, UPLOAD_CHUNK_BYTES))]), '0.part');
    const p1 = new FormData();
    p1.set('chunk', new Blob([new Uint8Array(data.slice(UPLOAD_CHUNK_BYTES))]), '1.part');
    expect(
      (
        await callRoute(uploadChunkRoute.POST, `/api/admin/uploads/${ids[1]}/0`, {
          cookie: admin.cookie,
          csrfToken: admin.csrfToken,
          params: { id: ids[1] ?? '', index: '0' },
          formData: p0,
        })
      ).status,
    ).toBe(204);
    expect(
      (
        await callRoute(uploadChunkRoute.POST, `/api/admin/uploads/${ids[1]}/1`, {
          cookie: admin.cookie,
          csrfToken: admin.csrfToken,
          params: { id: ids[1] ?? '', index: '1' },
          formData: p1,
        })
      ).status,
    ).toBe(204);

    const [c1, c2] = await Promise.all([
      callRoute(uploadCompleteRoute.POST, `/api/admin/uploads/${ids[1]}/complete`, {
        cookie: admin.cookie,
        csrfToken: admin.csrfToken,
        params: { id: ids[1] ?? '' },
        ip: '198.51.100.80',
      }),
      callRoute(uploadCompleteRoute.POST, `/api/admin/uploads/${ids[1]}/complete`, {
        cookie: admin.cookie,
        csrfToken: admin.csrfToken,
        params: { id: ids[1] ?? '' },
        ip: '198.51.100.81',
      }),
    ]);
    const statuses = [c1.status, c2.status].sort();
    expect(statuses[0]).toBe(201);
    expect([404, 409]).toContain(statuses[1]);
    expect(storage.files.size).toBe(1);
    expect(await t.db.select().from(uploads)).toHaveLength(0);
  });

  it('createMedia valida metadatos antes de escribir en storage', async () => {
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0]);
    await expect(
      createMedia(
        t.db,
        storage,
        { filename: 'foto.png', data: png, contentType: 'image/png' },
        { kind: 'image', bwFilter: 'url(javascript:alert(1))' },
      ),
    ).rejects.toThrow();
    expect(storage.files.size).toBe(0);
  });

  it('PATCH /api/admin/modules rechaza constructor, prototype y claves desconocidas', async () => {
    const admin = await setupAdminSession();
    for (const key of ['constructor', 'prototype', 'no-existe']) {
      const res = await callRoute(adminModulesRoute.PATCH, '/api/admin/modules', {
        method: 'PATCH',
        cookie: admin.cookie,
        csrfToken: admin.csrfToken,
        body: { [key]: { enabled: false } },
      });
      expect(res.status, key).toBe(400);
    }
  });

  it('registra auth.login_failed, auth.2fa_failed, bloquea reuso de código TOTP y limita DELETE /api/account', async () => {
    const admin = await setupAdminSession();

    // Login fallido registra auth.login_failed
    const badLogin = await callRoute(authLoginRoute.POST, '/api/auth/login', {
      body: { email: admin.email, password: 'clave-incorrecta-2026' },
      ip: '198.51.100.90',
    });
    expect(badLogin.status).toBe(401);

    // Login válido -> pending_2fa -> usar mismo TOTP dos veces dentro de 30 s
    const okLogin1 = await callRoute(authLoginRoute.POST, '/api/auth/login', {
      body: { email: admin.email, password: 'clave-admin-segura-2026' },
      ip: '198.51.100.91',
    });
    expect(okLogin1.status).toBe(200);
    const p1Csrf = ((await okLogin1.json()) as { csrf_token: string }).csrf_token;
    const p1Cookie =
      (okLogin1.headers.get('Set-Cookie') ?? '')
        .split(';')[0]
        ?.slice(`${SESSION_COOKIE_NAME}=`.length) ?? '';
    const code = currentTotp(admin.totpSecret);

    const first2fa = await callRoute(auth2faRoute.POST, '/api/auth/2fa', {
      cookie: p1Cookie,
      csrfToken: p1Csrf,
      body: { code },
      ip: '198.51.100.91',
    });
    expect(first2fa.status).toBe(200);

    // Segundo login con el mismo código TOTP debe fallar (anti-replay)
    const okLogin2 = await callRoute(authLoginRoute.POST, '/api/auth/login', {
      body: { email: admin.email, password: 'clave-admin-segura-2026' },
      ip: '198.51.100.92',
    });
    const p2Csrf = ((await okLogin2.json()) as { csrf_token: string }).csrf_token;
    const p2Cookie =
      (okLogin2.headers.get('Set-Cookie') ?? '')
        .split(';')[0]
        ?.slice(`${SESSION_COOKIE_NAME}=`.length) ?? '';

    const replay2fa = await callRoute(auth2faRoute.POST, '/api/auth/2fa', {
      cookie: p2Cookie,
      csrfToken: p2Csrf,
      body: { code },
      ip: '198.51.100.92',
    });
    expect(replay2fa.status).toBe(401);

    // Segundo admin + DELETE /api/account con tasa limitada
    const invRes = await callRoute(adminUsersRoute.POST, '/api/admin/users', {
      cookie: admin.cookie,
      csrfToken: admin.csrfToken,
      body: { email: 'editor2@a49.test', name: 'Editor', role: 'editor' },
    });
    expect(invRes.status).toBe(201);
    const inviteLogs = await t.db
      .select()
      .from(auditLog)
      .where(eq(auditLog.action, 'users.invited'));
    expect(JSON.stringify(inviteLogs[0]?.diff)).not.toContain('editor2@a49.test');

    for (let i = 0; i < 5; i++) {
      const badDel = await callRoute(accountDeleteRoute.DELETE, '/api/account', {
        method: 'DELETE',
        cookie: admin.cookie,
        csrfToken: admin.csrfToken,
        body: { password: 'wrong-password-1234' },
        ip: '198.51.100.95',
      });
      expect(badDel.status).toBe(401);
    }
    const limitedDel = await callRoute(accountDeleteRoute.DELETE, '/api/account', {
      method: 'DELETE',
      cookie: admin.cookie,
      csrfToken: admin.csrfToken,
      body: { password: 'wrong-password-1234' },
      ip: '198.51.100.95',
    });
    expect(limitedDel.status).toBe(429);

    const actions = (await t.db.select({ action: auditLog.action }).from(auditLog)).map(
      (r) => r.action,
    );
    expect(actions).toContain('auth.login_failed');
    expect(actions).toContain('auth.2fa_failed');
    expect(actions).toContain('account.delete_failed');
  });

  it('valida totpSecret >= 160 bits, rechaza ".." en rutas, sanea logs y aisla fallos de purga en cron', async () => {
    expect(
      acceptInviteSchema.safeParse({
        token: 'a'.repeat(32),
        password: 'clave-larga-segura-2026',
        totpSecret: 'JBSWY3DPEHPK3PXP', // solo 16 chars (80 bits)
        totpCode: '123456',
      }).success,
    ).toBe(false);
    expect(sitePathSchema.safeParse('/img/../etc/passwd').success).toBe(false);

    const logs: unknown[] = [];
    const drizzleLikeError = Object.assign(new Error('Failed query'), {
      code: '23505',
      query: 'select * from users where token = $1',
      params: ['secreto-en-claro-12345'],
    });
    const errRes = errorResponse(drizzleLikeError, (msg, data) => logs.push([msg, data]));
    expect(errRes.status).toBe(500);
    expect(JSON.stringify(logs)).not.toContain('secreto-en-claro-12345');
    expect(JSON.stringify(logs)).not.toContain('select * from users');
    expect(JSON.stringify(logs)).toContain('23505');

    const now = new Date('2026-12-15T03:00:00Z');
    await t.db.insert(rateLimits).values({
      bucket: 'b',
      ip_hash: 'old',
      window_start: new Date(now.getTime() - 48 * 60 * 60 * 1000),
    });

    const failingStrategy = {
      name: 'broken',
      purge: async () => {
        throw new Error('boom');
      },
    };
    const purged = await runRetentionPurges(
      t.db,
      now,
      [failingStrategy, ...RETENTION_STRATEGIES],
      () => undefined,
    );
    expect(purged[0]).toEqual({ name: 'broken', deleted: 0, failed: true });
    expect(await t.db.select().from(rateLimits)).toHaveLength(0);

    let published = false;
    const cron = createDailyCronHandler({
      getSecret: () => 'cron-sec',
      getDb: () => t.db,
      backendEnabled: () => true,
      publish: async () => {
        published = true;
        return { status: 'published', at: now };
      },
      now: () => now,
    });
    const url = new URL(`${ORIGIN}/api/cron/daily`);
    const cronRes = await cron({
      request: new Request(url, { headers: { authorization: 'Bearer cron-sec' } }),
      url,
      clientAddress: '198.51.100.99',
      params: {},
      locals: { principal: null },
    } as unknown as APIContext);
    expect(cronRes.status).toBe(200);
    expect(published).toBe(true);
  });
});
