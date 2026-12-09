import { z } from 'astro/zod';
import { describe, expect, it, vi } from 'vitest';
import { createIpHasher } from '../ipHash';
import { handle, type Handler, type Step } from '../pipeline';
import { json } from '../responses';
import { altcha } from './altcha';
import { audit, MemoryAuditSink, recordAudit, type AuditSink } from './audit';
import { auth, principalSlot, type Principal, type SessionResolver } from './auth';
import { csrf, CSRF_HEADER } from './csrf';
import { rbac, type AccessPolicy } from './rbac';
import { validate } from './validate';

const ORIGIN = 'https://a49.test';

function post(body: unknown, headers: Record<string, string> = {}) {
  return new Request(`${ORIGIN}/api/admin/concerts`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body: JSON.stringify(body),
  });
}

const run = (request: Request, steps: Step[], handler: Handler = () => json({ ok: true })) =>
  handle({ request, clientAddress: '203.0.113.7' }, steps, handler, { log: vi.fn() });

const editor: Principal = { userId: 'u1', role: 'editor', state: 'active', csrfToken: 'tok-123' };
const resolverFor = (principal: Principal | null): SessionResolver => ({
  resolve: async () => principal,
});

describe('validate', () => {
  const input = validate(z.object({ name: z.string().min(1), when: z.coerce.date() }));

  it('deja los datos validados y tipados al handler', async () => {
    const response = await run(post({ name: 'Fun Club', when: '2026-12-04' }), [input], (ctx) => {
      const data = input.get(ctx);
      return json({ name: data.name, year: data.when.getUTCFullYear() });
    });
    expect(await response.json()).toEqual({ name: 'Fun Club', year: 2026 });
  });

  it('responde 400 con las rutas de los campos, sin mensajes ni valores', async () => {
    const handler = vi.fn(() => json({}));
    const response = await run(
      post({ name: '', when: 'mañana', extra: '<script>' }),
      [input],
      handler,
    );
    expect(response.status).toBe(400);
    const body = await response.text();
    expect(JSON.parse(body)).toEqual({ error: 'invalid', fields: ['name', 'when'] });
    expect(body).not.toContain('script');
    expect(handler).not.toHaveBeenCalled();
  });

  it('valida la query string en las peticiones GET', async () => {
    const query = validate(z.object({ token: z.string().length(4) }), { source: 'query' });
    const good = await run(new Request(`${ORIGIN}/api/x?token=abcd`), [query]);
    const bad = await run(new Request(`${ORIGIN}/api/x?token=ab`), [query]);
    expect([good.status, bad.status]).toEqual([200, 400]);
  });
});

describe('auth (punto de extensión de WP4)', () => {
  it('sin sesión responde 401 genérico', async () => {
    const response = await run(post({}), [auth(resolverFor(null))]);
    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: 'unauthorized' });
  });

  it('deja la cuenta disponible para el handler', async () => {
    const step = auth(resolverFor(editor));
    const response = await run(post({}), [step], (ctx) => json({ user: step.get(ctx).userId }));
    expect(await response.json()).toEqual({ user: 'u1' });
  });

  it('una sesión pending_2fa solo vale donde se permite expresamente', async () => {
    const pending = resolverFor({ ...editor, state: 'pending_2fa' });
    expect((await run(post({}), [auth(pending)])).status).toBe(401);
    expect((await run(post({}), [auth(() => pending, { allowPending2fa: true })])).status).toBe(
      200,
    );
  });
});

describe('rbac (punto de extensión de WP4)', () => {
  const policy: AccessPolicy = {
    can: (principal, action, resource) =>
      principal.role === 'admin' || (action !== 'manage' && resource !== 'users'),
  };

  it('pregunta a la política con la acción y el recurso', async () => {
    const can = vi.fn(() => true);
    await run(post({}), [
      auth(resolverFor(editor)),
      rbac({ can }, 'update', (ctx) => ctx.url.pathname),
    ]);
    expect(can).toHaveBeenCalledWith(editor, 'update', '/api/admin/concerts');
  });

  it('responde 403 genérico si no hay permiso', async () => {
    const response = await run(post({}), [
      auth(resolverFor(editor)),
      rbac(policy, 'manage', 'users'),
    ]);
    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({ error: 'forbidden' });
  });

  it('sin auth antes, responde 401', async () => {
    expect((await run(post({}), [rbac(policy, 'read', 'concerts')])).status).toBe(401);
  });
});

describe('csrf (Origin + Sec-Fetch-Site + token de la sesión)', () => {
  const withSession = (headers: Record<string, string>) =>
    run(post({}, headers), [auth(resolverFor(editor)), csrf()]);

  it('acepta la petición del propio sitio con el token de la sesión', async () => {
    const response = await withSession({
      origin: ORIGIN,
      'sec-fetch-site': 'same-origin',
      [CSRF_HEADER]: 'tok-123',
    });
    expect(response.status).toBe(200);
  });

  it.each([
    ['sin Origin', { [CSRF_HEADER]: 'tok-123' }],
    ['con Origin ajeno', { origin: 'https://evil.test', [CSRF_HEADER]: 'tok-123' }],
    ['con Origin "null"', { origin: 'null', [CSRF_HEADER]: 'tok-123' }],
    [
      'desde otro sitio',
      { origin: ORIGIN, 'sec-fetch-site': 'cross-site', [CSRF_HEADER]: 'tok-123' },
    ],
    ['sin token', { origin: ORIGIN }],
    ['con un token erróneo', { origin: ORIGIN, [CSRF_HEADER]: 'tok-124' }],
  ])('rechaza la petición %s (403)', async (_case, headers) => {
    const response = await withSession(headers);
    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({ error: 'forbidden' });
  });

  it('sin sesión no hay token esperado: 403', async () => {
    const response = await run(post({}, { origin: ORIGIN, [CSRF_HEADER]: 'x' }), [csrf()]);
    expect(response.status).toBe(403);
  });

  it('no comprueba los métodos seguros', async () => {
    const response = await run(new Request(`${ORIGIN}/api/admin/concerts`), [csrf()]);
    expect(response.status).toBe(200);
  });

  it('con token: false solo comprueba el origen (formularios públicos)', async () => {
    const step = csrf({ token: false });
    expect((await run(post({}, { origin: ORIGIN }), [step])).status).toBe(200);
    expect((await run(post({}, { origin: 'https://evil.test' }), [step])).status).toBe(403);
  });

  it('admite un token esperado propio', async () => {
    const step = csrf({ token: async () => 'otro' });
    const response = await run(post({}, { origin: ORIGIN, [CSRF_HEADER]: 'otro' }), [step]);
    expect(response.status).toBe(200);
  });
});

describe('audit', () => {
  const hasher = createIpHasher('s');
  const steps = (sink: AuditSink) => [auth(resolverFor(editor)), audit({ sink, hasher })];

  it('registra la acción con la cuenta, el hash de IP y la hora si la respuesta es 2xx', async () => {
    const sink = new MemoryAuditSink();
    const now = new Date('2026-12-08T10:00:00Z');
    const response = await handle(
      { request: post({}), clientAddress: '203.0.113.7', now },
      steps(sink),
      (ctx) => {
        recordAudit(ctx, { action: 'create', entity: 'concerts', entity_id: 'c1', diff: { a: 1 } });
        return json({ ok: true }, { status: 201 });
      },
    );
    expect(response.status).toBe(201);
    expect(sink.records).toEqual([
      {
        action: 'create',
        entity: 'concerts',
        entity_id: 'c1',
        diff: { a: 1 },
        user_id: 'u1',
        ip_hash: hasher('203.0.113.7', now),
        at: now,
      },
    ]);
    expect(JSON.stringify(sink.records)).not.toContain('203.0.113.7');
  });

  it('no registra nada si el handler falla', async () => {
    const sink = new MemoryAuditSink();
    await run(post({}), steps(sink), (ctx) => {
      recordAudit(ctx, { action: 'delete', entity: 'concerts', entity_id: 'c1' });
      throw new Error('fallo');
    });
    expect(sink.records).toEqual([]);
  });

  it('si el registro falla, la respuesta se mantiene y el error va al log', async () => {
    const log = vi.fn();
    const sink: AuditSink = { record: async () => Promise.reject(new Error('bd caída')) };
    const response = await handle(
      { request: post({}) },
      [auth(resolverFor(editor)), audit({ sink: () => sink, hasher, log })],
      (ctx) => {
        recordAudit(ctx, { action: 'update', entity: 'concerts' });
        return json({ ok: true });
      },
    );
    expect(response.status).toBe(200);
    expect(log).toHaveBeenCalledOnce();
  });

  it('sin sesión registra user_id null', async () => {
    const sink = new MemoryAuditSink();
    await run(post({}), [audit({ sink, hasher })], (ctx) => {
      recordAudit(ctx, { action: 'publish', entity: 'site' });
      return json({});
    });
    expect(sink.records[0]?.user_id).toBeNull();
    expect(principalSlot.name).toBe('principal');
  });
});

describe('altcha (paso)', () => {
  const verifier = { verify: vi.fn(async (payload: string) => payload === 'bueno') };

  it('exige el payload del widget en el campo "altcha"', async () => {
    expect((await run(post({ altcha: 'bueno' }), [altcha(verifier)])).status).toBe(200);
    const missing = await run(post({}), [altcha(verifier)]);
    expect(missing.status).toBe(400);
    expect(await missing.json()).toEqual({ error: 'captcha_failed' });
    expect((await run(post({ altcha: 'malo' }), [altcha(verifier)])).status).toBe(400);
  });

  it('admite otro nombre de campo y formularios', async () => {
    const request = new Request(`${ORIGIN}/api/contact`, {
      method: 'POST',
      body: new URLSearchParams({ captcha: 'bueno' }),
    });
    expect((await run(request, [altcha(verifier, { field: 'captcha' })])).status).toBe(200);
  });

  it('sin captcha configurado responde 503', async () => {
    expect((await run(post({ altcha: 'bueno' }), [altcha(() => null)])).status).toBe(503);
  });
});
