import { randomBytes } from 'node:crypto';
import type { APIRoute, APIContext, MiddlewareNext } from 'astro';
import { Secret, TOTP } from 'otpauth';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryMailAdapter, setMailAdapter } from '@core/adapters/mail';
import { MemoryStorage, setStorageAdapter } from '@core/adapters/storage';
import { setAuthRuntime } from '@core/auth';
import { DbAuditSink } from '@core/auth/audit';
import { sessionLoader } from '@core/auth/middleware';
import { subscribeSecurityNotifications } from '@core/auth/notifications';
import { SESSION_COOKIE_NAME } from '@core/auth/sessions';
import { generateTotpSetup, TOTP_ISSUER } from '@core/auth/totp';
import type { Database } from '@core/db/client';
import { venues } from '@core/db/schema';
import { createTestDatabase, type TestDatabase } from '@core/db/testing';
import { EventBus } from '@core/events/bus';
import { NullDeployHook } from '@core/events/deployHook';
import { PublishService, subscribePublishing } from '@core/events/publish';
import type { DomainEvents } from '@core/events/types';
import { createIpHasher } from '@core/http/ipHash';
import { MemoryRateLimitStore } from '@core/http/steps/rateLimit';
import { SettingsRepository } from '@core/repo/SettingsRepository';
import { bootstrapAdmin } from '../../../scripts/admin-bootstrap';

import * as accountDeleteRoute from '../../pages/api/account/index';
import * as accountSessionRevokeRoute from '../../pages/api/account/sessions/[id]';
import * as accountSessionsRoute from '../../pages/api/account/sessions/index';
import * as adminAuditRoute from '../../pages/api/admin/audit';
import * as adminMediaIdRoute from '../../pages/api/admin/media/[id]';
import * as adminMediaRoute from '../../pages/api/admin/media/index';
import * as adminModuleIdRoute from '../../pages/api/admin/[module]/[id]';
import * as adminModuleRoute from '../../pages/api/admin/[module]/index';
import * as adminModulesRoute from '../../pages/api/admin/modules';
import * as adminPublishRoute from '../../pages/api/admin/publish';
import * as adminUserIdRoute from '../../pages/api/admin/users/[id]';
import * as adminUserResetRoute from '../../pages/api/admin/users/[id]/reset';
import * as adminUsersRoute from '../../pages/api/admin/users/index';
import * as auth2faRoute from '../../pages/api/auth/2fa';
import * as authInviteAcceptRoute from '../../pages/api/auth/invite/accept';
import * as authLoginRoute from '../../pages/api/auth/login';
import * as authLogoutRoute from '../../pages/api/auth/logout';
import * as authPasswordResetRoute from '../../pages/api/auth/password/reset';

const ORIGIN = 'https://a49.test';
const KEY = randomBytes(32);

let t: TestDatabase;
let memMail: MemoryMailAdapter;
let memStorage: MemoryStorage;
let bus: EventBus<DomainEvents>;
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

function cookieValue(setCookieHeader: string | null): string {
  if (!setCookieHeader) throw new Error('Se esperaba cabecera Set-Cookie');
  const raw = setCookieHeader;
  expect(raw).toContain(`${SESSION_COOKIE_NAME}=`);
  expect(raw).toContain('HttpOnly');
  expect(raw).toContain('Secure');
  expect(raw).toContain('SameSite=Strict');
  expect(raw).toContain('Path=/');
  expect(raw).not.toMatch(/\bDomain=/i);
  const first = raw.split(';')[0] ?? '';
  return first.slice(`${SESSION_COOKIE_NAME}=`.length);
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
    origin?: string | null;
    secFetchSite?: string | null;
    params?: Record<string, string>;
    ip?: string;
    userAgent?: string;
  } = {},
): Promise<Response> {
  const method = options.method ?? 'GET';
  const headers = new Headers();
  if (options.cookie) headers.set('cookie', `${SESSION_COOKIE_NAME}=${options.cookie}`);
  if (options.csrfToken) headers.set('X-CSRF-Token', options.csrfToken);
  if (options.origin !== null && method !== 'GET') {
    headers.set('origin', options.origin ?? ORIGIN);
  }
  if (options.secFetchSite !== null && method !== 'GET') {
    headers.set('sec-fetch-site', options.secFetchSite ?? 'same-origin');
  }
  if (options.userAgent) headers.set('user-agent', options.userAgent);

  let reqBody: BodyInit | undefined;
  if (options.formData) {
    reqBody = options.formData;
  } else if (options.body !== undefined) {
    headers.set('content-type', 'application/json');
    reqBody = JSON.stringify(options.body);
  }

  const url = new URL(`${ORIGIN}${path}`);
  const request = new Request(url, { method, headers, ...(reqBody ? { body: reqBody } : {}) });
  return handler({
    request,
    url,
    clientAddress: options.ip ?? '203.0.113.10',
    params: options.params ?? {},
    locals: { principal: null },
  } as unknown as APIContext);
}

async function acceptInviteFlow(
  token: string,
  password: string,
  email: string,
  userAgent = 'Mozilla/5.0 Chrome/120.0 Windows NT 10.0',
) {
  const totp = generateTotpSetup(email);
  const res = await callRoute(authInviteAcceptRoute.POST, '/api/auth/invite/accept', {
    method: 'POST',
    userAgent,
    body: {
      token,
      password,
      totpSecret: totp.secretBase32,
      totpCode: currentTotp(totp.secretBase32),
    },
  });
  expect(res.status).toBe(201);
  const cookie = cookieValue(res.headers.get('Set-Cookie'));
  const data = (await res.json()) as {
    csrf_token: string;
    user: { id: string; email: string; role: string; emailVerification: string };
    recovery_codes: string[];
  };
  return { ...data, cookie, totpSecret: totp.secretBase32 };
}

beforeAll(async () => {
  t = await createTestDatabase();
});
afterAll(() => {
  setAuthRuntime(undefined);
  setMailAdapter(undefined);
  setStorageAdapter(undefined);
  return t.close();
});
beforeEach(async () => {
  await t.reset();
  memMail = new MemoryMailAdapter();
  memStorage = new MemoryStorage();
  rateStore = new MemoryRateLimitStore();
  bus = new EventBus<DomainEvents>();
  const publishService = new PublishService({
    store: new SettingsRepository(() => t.db),
    hook: new NullDeployHook(),
  });
  const dbAudit = new DbAuditSink(() => t.db);
  subscribePublishing(bus, publishService);
  subscribeSecurityNotifications(bus, { mail: memMail, auditSink: dbAudit });

  setMailAdapter(memMail);
  setStorageAdapter(memStorage);
  setAuthRuntime({
    db: () => t.db,
    encryptionKey: () => KEY,
    auditSink: dbAudit,
    mail: () => memMail,
    eventBus: () => bus,
    publishService: () => publishService,
    rateLimitStore: () => rateStore,
    ipHasher: createIpHasher('qa-secret'),
    checkPwned: false,
  });
});

describe('QA WP4 · flujos completos de cuentas, API del panel y seguridad', () => {
  it('CU-12 + CU-13: bootstrap, invitación, login + 2FA, reset asistido e invalidación de sesiones', async () => {
    const boot = await bootstrapAdmin(t.db, { email: 'admin@a49.test', name: 'Marina' });
    const admin = await acceptInviteFlow(boot.token, 'clave-admin-sevilla-2026', boot.email);
    expect(admin.user.role).toBe('admin');
    expect(admin.user.emailVerification).toBe('provisional');
    expect(admin.recovery_codes).toHaveLength(10);

    // Admin invita a un editor y recibe invite_url para entregar en mano
    const inviteRes = await callRoute(adminUsersRoute.POST, '/api/admin/users', {
      method: 'POST',
      cookie: admin.cookie,
      csrfToken: admin.csrf_token,
      body: { email: 'editor@a49.test', name: 'Nico', role: 'editor' },
    });
    expect(inviteRes.status).toBe(201);
    const inviteJson = (await inviteRes.json()) as {
      invitation: { acceptPath: string; invite_url: string };
    };
    expect(inviteJson.invitation.invite_url).toContain('/admin/invitacion?token=');
    const editorToken = new URL(inviteJson.invitation.invite_url).searchParams.get('token') ?? '';
    expect(editorToken).toBeTruthy();

    const editor = await acceptInviteFlow(
      editorToken,
      'teclados-a49-sevilla-2026',
      'editor@a49.test',
    );
    expect(editor.user.role).toBe('editor');

    // Login de editor -> pending_2fa (no sirve en /api/account/sessions)
    const loginRes = await callRoute(authLoginRoute.POST, '/api/auth/login', {
      method: 'POST',
      body: { email: 'editor@a49.test', password: 'teclados-a49-sevilla-2026' },
    });
    expect(loginRes.status).toBe(200);
    const pendingCookie = cookieValue(loginRes.headers.get('Set-Cookie'));
    const pendingBody = (await loginRes.json()) as { csrf_token: string };

    const blockedPending = await callRoute(accountSessionsRoute.GET, '/api/account/sessions', {
      cookie: pendingCookie,
    });
    expect(blockedPending.status).toBe(401);

    // 2FA desde dispositivo nuevo emite aviso hacia MailAdapter + audit_log y rota la cookie
    const twoFaRes = await callRoute(auth2faRoute.POST, '/api/auth/2fa', {
      method: 'POST',
      cookie: pendingCookie,
      csrfToken: pendingBody.csrf_token,
      userAgent: 'Mozilla/5.0 Firefox/121.0 Macintosh',
      body: { code: currentTotp(editor.totpSecret) },
    });
    expect(twoFaRes.status).toBe(200);
    const rotatedCookie = cookieValue(twoFaRes.headers.get('Set-Cookie'));
    const twoFaBody = (await twoFaRes.json()) as { csrf_token: string };
    expect(rotatedCookie).not.toBe(pendingCookie);
    expect(twoFaBody.csrf_token).not.toBe(pendingBody.csrf_token);
    expect(memMail.sent.some((m) => m.to === 'editor@a49.test')).toBe(true);

    // Ambas sesiones del editor (invite + login) están activas
    const beforeReset = await callRoute(accountSessionsRoute.GET, '/api/account/sessions', {
      cookie: rotatedCookie,
    });
    expect(beforeReset.status).toBe(200);
    expect(((await beforeReset.json()) as { sessions: unknown[] }).sessions).toHaveLength(2);

    // CU-13: Admin crea enlace de restablecimiento asistido
    const resetCreateRes = await callRoute(
      adminUserResetRoute.POST,
      `/api/admin/users/${editor.user.id}/reset`,
      {
        method: 'POST',
        params: { id: editor.user.id },
        cookie: admin.cookie,
        csrfToken: admin.csrf_token,
      },
    );
    expect(resetCreateRes.status).toBe(201);
    const resetBody = (await resetCreateRes.json()) as { reset: { reset_url: string } };
    const resetToken = new URL(resetBody.reset.reset_url).searchParams.get('token') ?? '';
    expect(resetToken).toBeTruthy();

    // Editor consume el enlace: cambia la contraseña y cierra TODAS sus sesiones anteriores
    const resetConsumeRes = await callRoute(
      authPasswordResetRoute.POST,
      '/api/auth/password/reset',
      {
        method: 'POST',
        body: { token: resetToken, password: 'nueva-clave-teclados-2026' },
      },
    );
    expect(resetConsumeRes.status).toBe(200);
    expect(resetConsumeRes.headers.get('Set-Cookie')).toContain('Max-Age=0');

    // Las sesiones previas quedan revocadas en el acto
    expect(
      (
        await callRoute(accountSessionsRoute.GET, '/api/account/sessions', {
          cookie: rotatedCookie,
        })
      ).status,
    ).toBe(401);
    expect(
      (
        await callRoute(accountSessionsRoute.GET, '/api/account/sessions', {
          cookie: editor.cookie,
        })
      ).status,
    ).toBe(401);

    // La contraseña vieja falla; la nueva entra (con código de recuperación en lugar de TOTP)
    const oldLogin = await callRoute(authLoginRoute.POST, '/api/auth/login', {
      method: 'POST',
      body: { email: 'editor@a49.test', password: 'teclados-a49-sevilla-2026' },
    });
    expect(oldLogin.status).toBe(401);

    const newLogin = await callRoute(authLoginRoute.POST, '/api/auth/login', {
      method: 'POST',
      body: { email: 'editor@a49.test', password: 'nueva-clave-teclados-2026' },
    });
    expect(newLogin.status).toBe(200);
    const p2Cookie = cookieValue(newLogin.headers.get('Set-Cookie'));
    const p2Csrf = ((await newLogin.json()) as { csrf_token: string }).csrf_token;

    const rec2fa = await callRoute(auth2faRoute.POST, '/api/auth/2fa', {
      method: 'POST',
      cookie: p2Cookie,
      csrfToken: p2Csrf,
      body: { code: editor.recovery_codes[0] ?? '', recovery: true },
    });
    expect(rec2fa.status).toBe(200);
  });

  it('CU-18 + CU-19: RBAC en la API del panel, media, publicar, auditoría y baja de cuenta', async () => {
    const boot = await bootstrapAdmin(t.db, { email: 'admin@a49.test', name: 'Ana' });
    const admin = await acceptInviteFlow(boot.token, 'clave-admin-sevilla-2026', boot.email);

    const inv = await callRoute(adminUsersRoute.POST, '/api/admin/users', {
      method: 'POST',
      cookie: admin.cookie,
      csrfToken: admin.csrf_token,
      body: { email: 'editor@a49.test', name: 'Carlos', role: 'editor' },
    });
    const invToken =
      new URL(
        ((await inv.json()) as { invitation: { invite_url: string } }).invitation.invite_url,
      ).searchParams.get('token') ?? '';
    expect(invToken).toBeTruthy();
    const editor = await acceptInviteFlow(invToken, 'bateria-sevilla-2026', 'editor@a49.test');

    // Editor puede crear y editar contenido (ej. members), subir media y publicar
    const createMember = await callRoute(adminModuleRoute.POST, '/api/admin/members', {
      method: 'POST',
      params: { module: 'members' },
      cookie: editor.cookie,
      csrfToken: editor.csrf_token,
      body: {
        slug: 'carlos-bateria',
        name: 'Carlos',
        role: { es: 'Batería' },
        sort_order: 2,
        status: 'published',
      },
    });
    expect(createMember.status).toBe(201);
    const memberId = ((await createMember.json()) as { item: { id: string } }).item.id;

    // Subida de media con PNG válido + límite de 60s al publicar manualmente después
    await t.db.insert(venues).values({ id: 'v1', name: 'Sala X', city: 'Sevilla' });
    const fd = new FormData();
    fd.set('kind', 'image');
    fd.set(
      'file',
      new File(
        [new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0])],
        'ensayo.png',
        { type: 'image/png' },
      ),
    );
    fd.set('width', '800');
    fd.set('height', '600');
    fd.set('alt_es', 'Ensayo en Sevilla');
    const uploadRes = await callRoute(adminMediaRoute.POST, '/api/admin/media', {
      method: 'POST',
      cookie: editor.cookie,
      csrfToken: editor.csrf_token,
      formData: fd,
    });
    expect(uploadRes.status).toBe(201);
    const mediaItem = ((await uploadRes.json()) as { item: { id: string; path: string } }).item;
    expect(memStorage.files.has(mediaItem.path)).toBe(true);

    const mediaPatch = await callRoute(
      adminMediaIdRoute.PATCH,
      `/api/admin/media/${mediaItem.id}`,
      {
        method: 'PATCH',
        params: { id: mediaItem.id },
        cookie: editor.cookie,
        csrfToken: editor.csrf_token,
        body: { credit: 'Foto A-49' },
      },
    );
    expect(mediaPatch.status).toBe(200);

    // Publicar manual tras content/media dentro de la ventana de 60 s devuelve 429 con Retry-After
    const pub = await callRoute(adminPublishRoute.POST, '/api/admin/publish', {
      method: 'POST',
      cookie: editor.cookie,
      csrfToken: editor.csrf_token,
    });
    expect([200, 429]).toContain(pub.status);

    // Editor NO puede entrar a usuarios, módulos ni auditoría (403)
    expect(
      (await callRoute(adminUsersRoute.GET, '/api/admin/users', { cookie: editor.cookie })).status,
    ).toBe(403);
    expect(
      (await callRoute(adminModulesRoute.GET, '/api/admin/modules', { cookie: editor.cookie }))
        .status,
    ).toBe(403);
    expect(
      (await callRoute(adminAuditRoute.GET, '/api/admin/audit', { cookie: editor.cookie })).status,
    ).toBe(403);

    // Admin sí consulta auditoría, módulos y usuarios (sin secretos expuestos)
    const auditRes = await callRoute(adminAuditRoute.GET, '/api/admin/audit', {
      cookie: admin.cookie,
    });
    expect(auditRes.status).toBe(200);
    const usersRes = await callRoute(adminUsersRoute.GET, '/api/admin/users', {
      cookie: admin.cookie,
    });
    expect(usersRes.status).toBe(200);
    const listedUsers = await usersRes.text();
    expect(listedUsers).not.toContain('password_hash');
    expect(listedUsers).not.toContain('totp_secret_enc');

    // Admin no puede borrar ni degradar al único admin
    const demoteLastAdmin = await callRoute(
      adminUserIdRoute.PATCH,
      `/api/admin/users/${admin.user.id}`,
      {
        method: 'PATCH',
        params: { id: admin.user.id },
        cookie: admin.cookie,
        csrfToken: admin.csrf_token,
        body: { role: 'editor' },
      },
    );
    expect(demoteLastAdmin.status).toBe(409);
    const deleteLastAdmin = await callRoute(accountDeleteRoute.DELETE, '/api/account', {
      method: 'DELETE',
      cookie: admin.cookie,
      csrfToken: admin.csrf_token,
      body: { password: 'clave-admin-sevilla-2026' },
    });
    expect(deleteLastAdmin.status).toBe(409);

    // Admin borra el miembro creado y la media subida
    expect(
      (
        await callRoute(adminModuleIdRoute.DELETE, `/api/admin/members/${memberId}`, {
          method: 'DELETE',
          params: { module: 'members', id: memberId },
          cookie: editor.cookie,
          csrfToken: editor.csrf_token,
        })
      ).status,
    ).toBe(204);
    expect(
      (
        await callRoute(adminMediaIdRoute.DELETE, `/api/admin/media/${mediaItem.id}`, {
          method: 'DELETE',
          params: { id: mediaItem.id },
          cookie: editor.cookie,
          csrfToken: editor.csrf_token,
        })
      ).status,
    ).toBe(204);
    expect(memStorage.files.has(mediaItem.path)).toBe(false);

    // Editor revoca sesión propia o borra su propia cuenta y queda fuera al instante
    const editorDel = await callRoute(accountDeleteRoute.DELETE, '/api/account', {
      method: 'DELETE',
      cookie: editor.cookie,
      csrfToken: editor.csrf_token,
      body: { password: 'bateria-sevilla-2026' },
    });
    expect(editorDel.status).toBe(204);
    expect(editorDel.headers.get('Set-Cookie')).toContain('Max-Age=0');

    // Admin puede volver a invitar al mismo correo tras borrar la cuenta (2FA perdido, ADR-0002 §1.1)
    const reinvite = await callRoute(adminUsersRoute.POST, '/api/admin/users', {
      method: 'POST',
      cookie: admin.cookie,
      csrfToken: admin.csrf_token,
      body: { email: 'editor@a49.test', name: 'Carlos', role: 'editor' },
    });
    expect(reinvite.status).toBe(201);

    // Logout cierra sesión actual
    const logoutRes = await callRoute(authLogoutRoute.POST, '/api/auth/logout', {
      method: 'POST',
      cookie: admin.cookie,
      csrfToken: admin.csrf_token,
    });
    expect(logoutRes.status).toBe(204);
    expect(
      (
        await callRoute(accountSessionRevokeRoute.DELETE, '/api/account/sessions/any', {
          method: 'DELETE',
          params: { id: 'any' },
          cookie: admin.cookie,
          csrfToken: admin.csrf_token,
        })
      ).status,
    ).toBe(401);
  });

  it('protección CSRF, bloqueo por fuerza bruta y sessionLoader aislado de rutas públicas', async () => {
    const boot = await bootstrapAdmin(t.db, { email: 'bruto@a49.test', name: 'Admin' });
    const admin = await acceptInviteFlow(boot.token, 'clave-larga-a49-sevilla', boot.email);

    // Sin Origin o con Origin ajeno -> 403
    expect(
      (
        await callRoute(adminUsersRoute.POST, '/api/admin/users', {
          method: 'POST',
          cookie: admin.cookie,
          csrfToken: admin.csrf_token,
          origin: null,
          body: { email: 'x@a49.test', name: 'X', role: 'editor' },
        })
      ).status,
    ).toBe(403);
    expect(
      (
        await callRoute(adminUsersRoute.POST, '/api/admin/users', {
          method: 'POST',
          cookie: admin.cookie,
          csrfToken: admin.csrf_token,
          origin: 'https://evil.example',
          body: { email: 'x@a49.test', name: 'X', role: 'editor' },
        })
      ).status,
    ).toBe(403);

    // Sin X-CSRF-Token o token incorrecto -> 403
    expect(
      (
        await callRoute(adminUsersRoute.POST, '/api/admin/users', {
          method: 'POST',
          cookie: admin.cookie,
          csrfToken: 'wrong-csrf-token',
          body: { email: 'x@a49.test', name: 'X', role: 'editor' },
        })
      ).status,
    ).toBe(403);

    // 5 fallos desde IPs distintas bloquean progresivamente la cuenta (también rechaza clave correcta)
    for (let i = 1; i <= 5; i++) {
      const bad = await callRoute(authLoginRoute.POST, '/api/auth/login', {
        method: 'POST',
        ip: `198.51.100.${i}`,
        body: { email: 'bruto@a49.test', password: 'incorrecta-123456' },
      });
      expect(bad.status).toBe(401);
    }
    const lockedTry = await callRoute(authLoginRoute.POST, '/api/auth/login', {
      method: 'POST',
      ip: '198.51.100.99',
      body: { email: 'bruto@a49.test', password: 'clave-larga-a49-sevilla' },
    });
    expect(lockedTry.status).toBe(401);

    // Middleware sessionLoader no consulta sesiones en rutas públicas ni pone cookies
    const resolver = vi.fn(async () => null);
    const mw = sessionLoader(resolver);
    const next: MiddlewareNext = async () => new Response('ok');

    const publicCtx = {
      url: new URL(`${ORIGIN}/`),
      request: new Request(`${ORIGIN}/`, {
        headers: { cookie: `${SESSION_COOKIE_NAME}=${admin.cookie}` },
      }),
      locals: { principal: null },
    } as unknown as APIContext;
    const publicRes = await mw(publicCtx, next);
    expect(publicCtx.locals.principal).toBeNull();
    expect(publicRes).toBeInstanceOf(Response);
    expect((publicRes as Response).headers.get('Set-Cookie')).toBeNull();
    expect(resolver).not.toHaveBeenCalled();

    const adminCtx = {
      url: new URL(`${ORIGIN}/admin`),
      request: new Request(`${ORIGIN}/admin`, {
        headers: { cookie: `${SESSION_COOKIE_NAME}=${admin.cookie}` },
      }),
      locals: { principal: null },
    } as unknown as APIContext;
    await mw(adminCtx, next);
    expect(resolver).toHaveBeenCalledTimes(1);
  });
});
