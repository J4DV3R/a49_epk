import { randomBytes } from 'node:crypto';
import type { APIContext, APIRoute } from 'astro';
import { Secret, TOTP } from 'otpauth';
import { expect } from 'vitest';
import { MemoryMailAdapter, setMailAdapter } from '@core/adapters/mail';
import { MemoryStorage, setStorageAdapter } from '@core/adapters/storage';
import { DbAuditSink } from '@core/auth/audit';
import { subscribeSecurityNotifications } from '@core/auth/notifications';
import { SESSION_COOKIE_NAME } from '@core/auth/sessions';
import { generateTotpSetup, TOTP_ISSUER } from '@core/auth/totp';
import type { Database } from '@core/db/client';
import { EventBus } from '@core/events/bus';
import { NullDeployHook } from '@core/events/deployHook';
import { PublishService, subscribePublishing } from '@core/events/publish';
import type { DomainEvents } from '@core/events/types';
import { createIpHasher } from '@core/http/ipHash';
import { MemoryRateLimitStore } from '@core/http/steps/rateLimit';
import { SettingsRepository } from '@core/repo/SettingsRepository';
import * as authInviteAcceptRoute from '../../pages/api/auth/invite/accept';
import { setAuthRuntime } from './index';

/**
 * Arnés de las pruebas de la API (solo pruebas): llamar a una ruta como lo haría Astro, aceptar
 * una invitación con 2FA y montar el entorno del panel en memoria (correo, almacén, eventos).
 */

export const ORIGIN = 'https://a49.test';

export function currentTotp(secretBase32: string, now = new Date()): string {
  return new TOTP({
    issuer: TOTP_ISSUER,
    label: 'test',
    algorithm: 'SHA1',
    digits: 6,
    period: 30,
    secret: Secret.fromBase32(secretBase32),
  }).generate({ timestamp: now.getTime() });
}

/** Valor de la cookie de sesión, comprobando sus atributos de seguridad. */
export function cookieValue(setCookieHeader: string | null): string {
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

export interface CallOptions {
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
}

export async function callRoute(
  handler: APIRoute,
  path: string,
  options: CallOptions = {},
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

/** Acepta una invitación (contraseña + TOTP) y devuelve la sesión iniciada. */
export async function acceptInviteFlow(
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

export interface PanelRuntime {
  mail: MemoryMailAdapter;
  storage: MemoryStorage;
  bus: EventBus<DomainEvents>;
  rateStore: MemoryRateLimitStore;
  publishService: PublishService;
}

/** Entorno del panel en memoria sobre la base de datos de prueba. */
export function installPanelRuntime(db: () => Database): PanelRuntime {
  const mail = new MemoryMailAdapter();
  const storage = new MemoryStorage();
  const rateStore = new MemoryRateLimitStore();
  const bus = new EventBus<DomainEvents>();
  const publishService = new PublishService({
    store: new SettingsRepository(db),
    hook: new NullDeployHook(),
  });
  const dbAudit = new DbAuditSink(db);
  subscribePublishing(bus, publishService);
  subscribeSecurityNotifications(bus, { mail, auditSink: dbAudit });

  setMailAdapter(mail);
  setStorageAdapter(storage);
  setAuthRuntime({
    db,
    encryptionKey: () => KEY,
    auditSink: dbAudit,
    mail: () => mail,
    eventBus: () => bus,
    publishService: () => publishService,
    rateLimitStore: () => rateStore,
    ipHasher: createIpHasher('qa-secret'),
    checkPwned: false,
  });
  return { mail, storage, bus, rateStore, publishService };
}

const KEY = randomBytes(32);

export function uninstallPanelRuntime(): void {
  setAuthRuntime(undefined);
  setMailAdapter(undefined);
  setStorageAdapter(undefined);
}
