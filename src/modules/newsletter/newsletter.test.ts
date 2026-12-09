import type { APIContext, APIRoute } from 'astro';
import { solveChallenge, type Challenge } from 'altcha-lib';
import { deriveKey } from 'altcha-lib/algorithms/pbkdf2';
import { eq } from 'drizzle-orm';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { setCaptcha } from '@core/adapters/captcha';
import { AltchaCaptcha } from '@core/adapters/captcha/AltchaCaptcha';
import { MemoryReplayStore } from '@core/adapters/captcha/replay';
import { MemoryMailAdapter, setMailAdapter } from '@core/adapters/mail';
import { setMailAddressesOverride } from '@core/adapters/mail/config';
import { setCapabilitiesOverride } from '@core/capabilities';
import { setAuthRuntime } from '@core/auth';
import { DbAuditSink } from '@core/auth/audit';
import { createIpHasher } from '@core/http/ipHash';
import type { Database } from '@core/db/client';
import { posts, subscribers, suppressionList, users } from '@core/db/schema';
import { createTestDatabase, type TestDatabase } from '@core/db/testing';
import * as adminExportRoute from '../../pages/api/admin/newsletter/export';
import * as adminSendRoute from '../../pages/api/admin/newsletter/send';
import * as confirmRoute from '../../pages/api/newsletter/confirm';
import * as subscribeRoute from '../../pages/api/newsletter/index';
import * as unsubRoute from '../../pages/api/newsletter/unsubscribe';
import { handleNewsPublished } from './events';
import { NewsletterService } from './service';
import { hashEmail, NEWSLETTER_CONSENT_VERSION, setNewsletterSecretOverride } from './tokens';

const ORIGIN = 'https://a49.test';
let t: TestDatabase;
let memMail: MemoryMailAdapter;
let captcha: AltchaCaptcha;

vi.mock('@core/db', () => ({
  isDatabaseConfigured: () => true,
  getDb: (): Database => t.db,
}));

async function solveChallengeB64(challenge: Challenge): Promise<string> {
  const solution = await solveChallenge({ challenge, deriveKey });
  if (!solution) throw new Error('no challenge solution');
  return Buffer.from(JSON.stringify({ challenge, solution })).toString('base64');
}

async function callRoute(
  handler: APIRoute,
  path: string,
  options: {
    method?: string;
    body?: unknown;
    rawBody?: string;
    contentType?: string;
    origin?: string | null;
    csrfToken?: string;
    role?: 'admin' | 'editor';
    ip?: string;
  } = {},
) {
  const method = options.method ?? 'POST';
  const headers = new Headers();
  if (options.origin !== null && method !== 'GET') {
    headers.set('origin', options.origin ?? ORIGIN);
    headers.set('sec-fetch-site', 'same-origin');
  }
  if (options.csrfToken) headers.set('X-CSRF-Token', options.csrfToken);

  let bodyInit: BodyInit | undefined;
  if (options.rawBody !== undefined) {
    headers.set('content-type', options.contentType ?? 'application/x-www-form-urlencoded');
    bodyInit = options.rawBody;
  } else if (options.body !== undefined) {
    headers.set('content-type', 'application/json');
    bodyInit = JSON.stringify(options.body);
  }

  const url = new URL(`${ORIGIN}${path}`);
  const request = new Request(url, { method, headers, ...(bodyInit ? { body: bodyInit } : {}) });
  return handler({
    request,
    url,
    clientAddress: options.ip ?? '203.0.113.50',
    params: {},
    locals: {
      principal: options.role
        ? { userId: `u-${options.role}`, role: options.role, state: 'active', csrfToken: 'tok-1' }
        : null,
    },
  } as unknown as APIContext);
}

beforeAll(async () => {
  t = await createTestDatabase();
});
afterAll(() => t.close());

beforeEach(async () => {
  await t.reset();
  memMail = new MemoryMailAdapter();
  captcha = new AltchaCaptcha({
    hmacKey: 'nl-hmac',
    replay: new MemoryReplayStore(),
    cost: 1,
    counter: [1, 10],
  });
  setMailAdapter(memMail);
  setCaptcha(captcha);
  setCapabilitiesOverride({ mail: true });
  setMailAddressesOverride({ from: 'no-reply@a49.test', to: 'banda@a49.test' });
  setNewsletterSecretOverride('newsletter-test-secret');
  setAuthRuntime({
    resolver: { resolve: async (ctx) => ctx.astro?.locals.principal ?? null },
    auditSink: new DbAuditSink(() => t.db),
    ipHasher: createIpHasher('test-ip-hash-secret'),
  });
});

afterEach(() => {
  setAuthRuntime(undefined);
  setCapabilitiesOverride(undefined);
  setMailAddressesOverride(undefined);
  setNewsletterSecretOverride(undefined);
  setMailAdapter(undefined);
  setCaptcha(undefined);
});

describe('módulo newsletter (CU-11, CU-16, R-16)', () => {
  it('completa doble opt-in, evita fuga en duplicado y gestiona baja RFC 8058 + lista de supresión', async () => {
    const altcha = await solveChallengeB64(await captcha.createChallenge());
    const subRes = await callRoute(subscribeRoute.POST, '/api/newsletter', {
      body: {
        email: 'Fan@Example.Test',
        privacy_accepted: true,
        altcha,
      },
    });
    expect(subRes.status).toBe(202);
    expect(await subRes.json()).toEqual({ ok: true });
    expect(memMail.sent).toHaveLength(1);

    const confirmMail = memMail.sent[0];
    if (!confirmMail) throw new Error('Se esperaba correo de confirmación');
    expect(confirmMail.headers?.['List-Unsubscribe-Post']).toBe('List-Unsubscribe=One-Click');
    const confirmMatch = /confirmar\?token=([^\s&]+)/.exec(confirmMail.text);
    const confirmToken = decodeURIComponent(confirmMatch?.[1] ?? '');
    expect(confirmToken.length).toBeGreaterThan(20);

    const [pendingRow] = await t.db.select().from(subscribers);
    expect(pendingRow).toMatchObject({
      email: 'fan@example.test',
      status: 'pending',
      consent_version: NEWSLETTER_CONSENT_VERSION,
    });

    const confirmRes = await callRoute(confirmRoute.POST, '/api/newsletter/confirm', {
      body: { token: confirmToken },
    });
    expect(confirmRes.status).toBe(200);

    const [confirmedRow] = await t.db.select().from(subscribers);
    expect(confirmedRow?.status).toBe('confirmed');
    expect(confirmedRow?.confirmed_at).toBeInstanceOf(Date);

    // Duplicado ya confirmado -> misma respuesta 202 sin revelar ni duplicar filas
    const altchaDup = await solveChallengeB64(await captcha.createChallenge());
    const dupRes = await callRoute(subscribeRoute.POST, '/api/newsletter', {
      ip: '203.0.113.51',
      body: { email: 'fan@example.test', privacy_accepted: true, altcha: altchaDup },
    });
    expect(dupRes.status).toBe(202);
    expect(await dupRes.json()).toEqual({ ok: true });
    expect(memMail.sent).toHaveLength(1);
    expect(await t.db.select().from(subscribers)).toHaveLength(1);

    // Baja RFC 8058 POST sin cabecera Origin usando el enlace List-Unsubscribe del correo
    const unsubHeader = confirmMail.headers?.['List-Unsubscribe'] ?? '';
    const unsubUrl = new URL(unsubHeader.slice(1, -1));
    const unsubRes = await callRoute(unsubRoute.POST, `${unsubUrl.pathname}${unsubUrl.search}`, {
      origin: null,
      rawBody: 'List-Unsubscribe=One-Click',
    });
    expect(unsubRes.status).toBe(200);
    expect(await t.db.select().from(subscribers)).toHaveLength(0);

    const suppressed = await t.db.select().from(suppressionList);
    expect(suppressed).toHaveLength(1);
    expect(suppressed[0]?.email_hash).toBe(hashEmail('fan@example.test'));
    expect(suppressed[0]?.reason).toBe('unsubscribed');
  });

  it('impide envío a suprimidos, aplica RBAC (admin vs editor), escapa CSV y dispara CU-16 news.published', async () => {
    const svc = new NewsletterService(t.db, memMail);
    await t.db.insert(users).values({
      id: 'u-admin',
      email: 'admin@a49.test',
      name: 'Admin',
      role: 'admin',
      password_hash: 'h',
      totp_secret_enc: 'e',
    });
    await t.db.insert(subscribers).values([
      {
        id: 's1',
        email: 'ok@a49.test',
        locale: 'es',
        status: 'confirmed',
        unsubscribe_token_hash: 'h1',
        consent_version: NEWSLETTER_CONSENT_VERSION,
      },
      {
        id: 's2',
        email: 'suppressed@a49.test',
        locale: 'es',
        status: 'confirmed',
        unsubscribe_token_hash: 'h2',
        consent_version: NEWSLETTER_CONSENT_VERSION,
      },
      {
        id: 's3',
        email: '=cmd@a49.test',
        locale: 'es',
        status: 'pending',
        unsubscribe_token_hash: 'h3',
        consent_version: NEWSLETTER_CONSENT_VERSION,
      },
    ]);
    await t.db.insert(suppressionList).values({
      email_hash: hashEmail('suppressed@a49.test'),
      reason: 'unsubscribed',
    });

    // Editor bloqueado con 403 en send y export
    const editorSend = await callRoute(adminSendRoute.POST, '/api/admin/newsletter/send', {
      role: 'editor',
      csrfToken: 'tok-1',
      body: { subject: 'Aviso', body: 'Nuevo concierto confirmado en Sevilla.' },
    });
    expect(editorSend.status).toBe(403);

    const editorExport = await callRoute(adminExportRoute.GET, '/api/admin/newsletter/export', {
      method: 'GET',
      role: 'editor',
    });
    expect(editorExport.status).toBe(403);

    // Admin envía y solo recibe el confirmado no suprimido
    const adminSend = await callRoute(adminSendRoute.POST, '/api/admin/newsletter/send', {
      role: 'admin',
      csrfToken: 'tok-1',
      body: { subject: 'Nuevo concierto', body: 'Nos vemos este viernes en Sevilla.' },
    });
    expect(adminSend.status).toBe(200);
    expect(await adminSend.json()).toEqual({ ok: true, sent: 1, skipped: 1 });
    expect(memMail.sent.map((m) => m.to)).toEqual(['ok@a49.test']);
    expect(memMail.sent[0]?.headers?.['List-Unsubscribe-Post']).toBe('List-Unsubscribe=One-Click');

    // Exportación CSV neutraliza fórmulas (=)
    const exportRes = await callRoute(adminExportRoute.GET, '/api/admin/newsletter/export', {
      method: 'GET',
      role: 'admin',
    });
    expect(exportRes.status).toBe(200);
    const csv = await exportRes.text();
    expect(csv).toContain('"\'=cmd@a49.test"');

    // Evento CU-16 news.published
    memMail.clear();
    await t.db.insert(posts).values({
      id: 'post-1',
      slug: 'estreno-single',
      title: { es: 'Estrenamos single' },
      excerpt: { es: 'Ya disponible en plataformas.' },
      body: { es: 'Cuerpo completo de la noticia.' },
      status: 'published',
    });
    await handleNewsPublished(
      { id: 'post-1', slug: 'estreno-single' },
      { db: t.db, mail: memMail, origin: ORIGIN },
    );
    expect(memMail.sent).toHaveLength(1);
    expect(memMail.sent[0]?.subject).toContain('Estrenamos single');
    expect(memMail.sent[0]?.to).toBe('ok@a49.test');

    // Comprobación de que deleteSubscriberById añade a supresión
    await svc.deleteSubscriberById('s1');
    const stillS1 = await t.db.select().from(subscribers).where(eq(subscribers.id, 's1'));
    expect(stillS1).toHaveLength(0);
  });
});
