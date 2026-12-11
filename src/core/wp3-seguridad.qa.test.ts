/**
 * QA WP3 · seguridad del backend base: pipeline HTTP (cuerpo, errores, no-store, CSRF, rate
 * limit), ALTCHA, interruptor BACKEND_ENABLED y GitHubRepoStorage (con la API simulada: nunca
 * se llama a GitHub).
 *
 * Los tests marcados con [DEFECTO] describen el comportamiento esperado y fallan mientras el
 * defecto siga abierto (informe de QA de WP3).
 */
import { solveChallenge, type Challenge } from 'altcha-lib';
import { deriveKey } from 'altcha-lib/algorithms/pbkdf2';
import type { APIContext } from 'astro';
import { describe, expect, it, vi } from 'vitest';
import { AltchaCaptcha } from './adapters/captcha/AltchaCaptcha';
import { MemoryReplayStore } from './adapters/captcha/replay';
import { GitHubRepoStorage } from './adapters/storage/GitHubRepoStorage';
import { planUpload } from './adapters/storage/policy';
import type { UploadInput } from './adapters/storage/types';
import { backendGate, isBackendPath } from './http/backendGate';
import { HttpError } from './http/errors';
import { createIpHasher } from './http/ipHash';
import { handle, type Handler, type Step } from './http/pipeline';
import { json } from './http/responses';
import { csrf, CSRF_HEADER } from './http/steps/csrf';
import { auth, type Principal } from './http/steps/auth';
import { MemoryRateLimitStore, rateLimit } from './http/steps/rateLimit';
import { validate } from './http/steps/validate';
import { z } from 'astro/zod';

const ORIGIN = 'https://a49.test';
const silent = { log: vi.fn() };
const ok: Handler = () => json({ ok: true });

const run = (request: Request, steps: Step[] = [], handler: Handler = ok, maxBodyBytes?: number) =>
  handle({ request, clientAddress: '203.0.113.7' }, steps, handler, {
    log: vi.fn(),
    ...(maxBodyBytes ? { maxBodyBytes } : {}),
  });

/** Cuerpo en streaming, sin Content-Length (Transfer-Encoding: chunked). */
function streamed(text: string, contentType: string, chunk = 64 * 1024): Request {
  const bytes = new TextEncoder().encode(text);
  let offset = 0;
  const body = new ReadableStream<Uint8Array>({
    pull(controller) {
      if (offset >= bytes.length) return controller.close();
      controller.enqueue(bytes.subarray(offset, offset + chunk));
      offset += chunk;
    },
  });
  return new Request(`${ORIGIN}/api/x`, {
    method: 'POST',
    headers: { 'content-type': contentType },
    body,
    duplex: 'half',
  } as RequestInit);
}

const readBody: Handler = async (ctx) => json({ type: typeof (await ctx.body()) });

// ---------------------------------------------------------------------------
// Pipeline: cuerpo de la petición

describe('QA WP3 · pipeline: cuerpo de la petición', () => {
  it('JSON malformado: 400 genérico, sin el texto del parser', async () => {
    const response = await run(
      new Request(`${ORIGIN}/api/x`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: '{"a": 1,,}',
      }),
      [],
      readBody,
    );
    expect(response.status).toBe(400);
    const text = await response.text();
    expect(JSON.parse(text)).toEqual({ error: 'bad_request' });
    expect(text).not.toMatch(/Unexpected|position|JSON/);
  });

  it('JSON anidado a gran profundidad: 400, no 500 ni caída', async () => {
    const deep = '['.repeat(200_000) + ']'.repeat(200_000);
    const response = await run(
      new Request(`${ORIGIN}/api/x`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: deep,
      }),
      [],
      readBody,
    );
    expect([200, 400]).toContain(response.status);
  });

  it('tipos de contenido inesperados con cuerpo: 415', async () => {
    for (const type of ['text/plain', 'application/xml', 'application/ld+json', '']) {
      const headers: Record<string, string> = type ? { 'content-type': type } : {};
      const request = new Request(`${ORIGIN}/api/x`, { method: 'POST', headers, body: '{"a":1}' });
      // Sin content-type, fetch pone text/plain; se fuerza a vacío para probar ese caso.
      if (!type) request.headers.delete('content-type');
      const response = await run(request, [], readBody);
      expect(response.status, `content-type "${type}"`).toBe(415);
      expect(await response.json()).toEqual({ error: 'unsupported_media_type' });
    }
  });

  it('application/json con parámetros y en mayúsculas se acepta', async () => {
    const response = await run(
      new Request(`${ORIGIN}/api/x`, {
        method: 'POST',
        headers: { 'content-type': 'Application/JSON; charset=UTF-8' },
        body: '{"a":1}',
      }),
      [],
      readBody,
    );
    expect(response.status).toBe(200);
  });

  it('JSON enorme sin Content-Length (streaming): 413', async () => {
    const big = JSON.stringify({ a: 'x'.repeat(1_100_000) });
    const response = await run(streamed(big, 'application/json'), [], readBody);
    expect(response.status).toBe(413);
  });

  it('Content-Length falso (dice poco y manda mucho): 413', async () => {
    const big = JSON.stringify({ a: 'x'.repeat(2_000) });
    const request = new Request(`${ORIGIN}/api/x`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'content-length': '10' },
      body: big,
    });
    const response = await run(request, [], readBody, 1_000);
    expect(response.status).toBe(413);
  });

  it('[DEFECTO] multipart enorme sin Content-Length: 413 (no se lee entero en memoria)', async () => {
    const boundary = 'qa-boundary';
    const form =
      `--${boundary}\r\nContent-Disposition: form-data; name="a"\r\n\r\n` +
      'x'.repeat(2_000_000) +
      `\r\n--${boundary}--\r\n`;
    const response = await run(
      streamed(form, `multipart/form-data; boundary=${boundary}`),
      [],
      readBody,
    );
    expect(response.status).toBe(413);
  });

  it('[DEFECTO] urlencoded enorme sin Content-Length: 413', async () => {
    const response = await run(
      streamed(`a=${'x'.repeat(2_000_000)}`, 'application/x-www-form-urlencoded'),
      [],
      readBody,
    );
    expect(response.status).toBe(413);
  });

  it('__proto__ en el cuerpo no contamina prototipos ni llega al handler', async () => {
    const schema = z.object({ name: z.string() });
    const input = validate(schema);
    let seen: unknown;
    const response = await run(
      new Request(`${ORIGIN}/api/x`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: '{"name":"a","__proto__":{"isAdmin":true},"constructor":{"prototype":{"x":1}}}',
      }),
      [input],
      (ctx) => {
        seen = input.get(ctx);
        return ok(ctx);
      },
    );
    expect(response.status).toBe(200);
    expect(seen).toEqual({ name: 'a' });
    expect(({} as Record<string, unknown>).isAdmin).toBeUndefined();
    expect(Object.getPrototypeOf(seen)).toBe(Object.prototype);
  });
});

// ---------------------------------------------------------------------------
// Pipeline: errores y cabeceras

describe('QA WP3 · pipeline: errores genéricos y no-store', () => {
  const failures: [string, Handler][] = [
    ['HttpError', () => Promise.reject(new HttpError(418, 'teapot'))],
    ['ZodError', () => z.object({ a: z.string() }).parse({ a: 1, secreto: 'x' }) as never],
    [
      'error de BD',
      () => {
        throw Object.assign(new Error('duplicate key value violates "users_email_key" (a@b.c)'), {
          code: 'XX000',
        });
      },
    ],
    [
      'error con causa',
      () => {
        throw new Error('fallo', { cause: new Error('DATABASE_URL=postgres://u:p@h/db') });
      },
    ],
  ];

  for (const [name, handler] of failures) {
    it(`${name}: sin detalles internos, JSON, no-store y sin cookies`, async () => {
      const response = await run(new Request(`${ORIGIN}/api/x`), [], handler);
      const text = await response.text();
      expect(Object.keys(JSON.parse(text)).sort()).toEqual(
        name === 'ZodError' ? ['error', 'fields'] : ['error'],
      );
      expect(text).not.toMatch(/postgres|users_email|a@b\.c|secreto|Expected|stack|at /);
      expect(response.headers.get('cache-control')).toBe('no-store');
      expect(response.headers.get('content-type')).toContain('application/json');
      expect(response.headers.get('set-cookie')).toBeNull();
    });
  }

  it('respuesta 2xx propia del handler: se añade no-store', async () => {
    const response = await run(
      new Request(`${ORIGIN}/api/x`),
      [],
      () => new Response('hola', { status: 200 }),
    );
    expect(response.headers.get('cache-control')).toBe('no-store');
  });

  it('[DEFECTO] una redirección del handler (Response.redirect) también lleva no-store', async () => {
    const response = await run(new Request(`${ORIGIN}/api/x`), [], () =>
      Response.redirect(`${ORIGIN}/gracias`, 303),
    );
    expect(response.status).toBe(303);
    expect(response.headers.get('cache-control')).toBe('no-store');
  });
});

// ---------------------------------------------------------------------------
// CSRF

describe('QA WP3 · CSRF (Origin, Sec-Fetch-Site y token)', () => {
  const editor: Principal = { userId: 'u1', role: 'editor', state: 'active', csrfToken: 'tok-1' };
  const steps = [auth({ resolve: async () => editor }), csrf()];
  const post = (headers: Record<string, string>, method = 'POST') =>
    new Request(`${ORIGIN}/api/admin/x`, {
      method,
      headers: { 'content-type': 'application/json', ...headers },
      body: '{}',
    });
  const good = { origin: ORIGIN, 'sec-fetch-site': 'same-origin', [CSRF_HEADER]: 'tok-1' };

  it('la petición legítima pasa', async () => {
    expect((await run(post(good), steps)).status).toBe(200);
    // Navegadores antiguos sin Sec-Fetch-Site: basta con Origin + token.
    const { 'sec-fetch-site': _omit, ...noSite } = good;
    void _omit;
    expect((await run(post(noSite), steps)).status).toBe(200);
  });

  const origins: [string, string | null][] = [
    ['sin Origin', null],
    ['Origin "null"', 'null'],
    ['otro dominio', 'https://evil.example'],
    ['subdominio', 'https://sub.a49.test'],
    ['dominio que contiene el nuestro', 'https://a49.test.evil.example'],
    ['http en vez de https', 'http://a49.test'],
    ['otro puerto', 'https://a49.test:8443'],
    ['con barra final', 'https://a49.test/'],
    ['vacío', ''],
  ];
  for (const [name, origin] of origins) {
    it(`${name}: 403`, async () => {
      const headers: Record<string, string> = { ...good };
      if (origin === null) delete headers.origin;
      else headers.origin = origin;
      const response = await run(post(headers), steps);
      expect(response.status).toBe(403);
      expect(await response.json()).toEqual({ error: 'forbidden' });
      expect(response.headers.get('cache-control')).toBe('no-store');
    });
  }

  for (const site of ['cross-site', 'same-site', 'none', '']) {
    it(`Sec-Fetch-Site "${site}" con Origin correcto: 403`, async () => {
      expect((await run(post({ ...good, 'sec-fetch-site': site }), steps)).status).toBe(403);
    });
  }

  for (const [name, token] of [
    ['sin token', null],
    ['token vacío', ''],
    ['token distinto', 'tok-2'],
    ['prefijo del token', 'tok-'],
  ] as const) {
    it(`${name}: 403`, async () => {
      const headers: Record<string, string> = { ...good };
      if (token === null) delete headers['X-CSRF-Token'];
      else headers[CSRF_HEADER] = token;
      expect((await run(post(headers), steps)).status).toBe(403);
    });
  }

  it('PUT, PATCH y DELETE también se comprueban', async () => {
    for (const method of ['PUT', 'PATCH', 'DELETE']) {
      expect((await run(post({ origin: 'https://evil.example' }, method), steps)).status).toBe(403);
    }
  });
});

// ---------------------------------------------------------------------------
// Rate limit

describe('QA WP3 · rate limit', () => {
  const hasher = createIpHasher('secreto-qa');
  const NOW = new Date('2026-12-08T10:00:00Z');
  const call = (step: Step, clientAddress: string, headers: Record<string, string> = {}) =>
    handle(
      { request: new Request(`${ORIGIN}/api/x`, { headers }), clientAddress, now: NOW },
      [step],
      ok,
      silent,
    );
  const limited = () =>
    rateLimit({
      bucket: 'qa',
      limit: 2,
      windowSeconds: 60,
      store: new MemoryRateLimitStore(),
      hasher,
    });

  it('las cabeceras X-Forwarded-For, X-Real-IP o Forwarded no cambian el contador', async () => {
    const step = limited();
    await call(step, '198.51.100.1');
    await call(step, '198.51.100.1');
    const spoofed: Record<string, string>[] = [
      { 'x-forwarded-for': '10.0.0.1' },
      { 'x-forwarded-for': '10.0.0.2, 198.51.100.1' },
      { 'x-real-ip': '10.0.0.3' },
      { forwarded: 'for=10.0.0.4' },
      { 'x-vercel-forwarded-for': '10.0.0.5' },
    ];
    for (const headers of spoofed) {
      expect((await call(step, '198.51.100.1', headers)).status).toBe(429);
    }
  });

  it('la respuesta 429 es genérica, con Retry-After y no-store', async () => {
    const step = limited();
    await call(step, '198.51.100.2');
    await call(step, '198.51.100.2');
    const blocked = await call(step, '198.51.100.2');
    expect(blocked.status).toBe(429);
    expect(blocked.headers.get('retry-after')).toBe('60');
    expect(blocked.headers.get('cache-control')).toBe('no-store');
    expect(await blocked.json()).toEqual({ error: 'rate_limited' });
  });

  it('[DEFECTO] las IPv6 de un mismo /64 comparten contador (si no, se salta con rotar la IP)', async () => {
    const step = limited();
    const statuses: number[] = [];
    for (let i = 1; i <= 5; i++) statuses.push((await call(step, `2001:db8:1:1::${i}`)).status);
    expect(statuses).toEqual([200, 200, 429, 429, 429]);
  });
});

// ---------------------------------------------------------------------------
// ALTCHA

describe('QA WP3 · ALTCHA', () => {
  const FAST = { cost: 1, counter: [1, 20] as const };
  const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64');
  const decode = (payload: string) =>
    JSON.parse(Buffer.from(payload, 'base64').toString()) as {
      challenge: Challenge;
      solution: { counter: number; derivedKey: string };
    };
  async function solve(challenge: Challenge): Promise<string> {
    const solution = await solveChallenge({ challenge, deriveKey });
    if (!solution) throw new Error('sin solución');
    return encode({ challenge, solution });
  }
  const captcha = () =>
    new AltchaCaptcha({ hmacKey: 'k', replay: new MemoryReplayStore(), ...FAST });

  it('replay con el payload recodificado (espacios, orden, base64 sin relleno): rechazado', async () => {
    const c = captcha();
    const payload = await solve(await c.createChallenge());
    expect(await c.verify(payload)).toBe(true);
    const data = decode(payload);
    const variants = [
      Buffer.from(JSON.stringify(data, null, 2)).toString('base64'),
      encode({ solution: data.solution, challenge: data.challenge }),
      payload.replace(/=+$/, ''),
      Buffer.from(JSON.stringify(data)).toString('base64url'),
    ];
    for (const variant of variants) expect(await c.verify(variant)).toBe(false);
  });

  it('peticiones simultáneas con el mismo payload: solo una pasa', async () => {
    const c = captcha();
    const payload = await solve(await c.createChallenge());
    const results = await Promise.all(Array.from({ length: 5 }, () => c.verify(payload)));
    expect(results.filter(Boolean)).toHaveLength(1);
  });

  it('reto caducado justo en el límite: rechazado', async () => {
    let now = new Date('2026-12-08T10:00:00Z');
    const c = new AltchaCaptcha({
      hmacKey: 'k',
      replay: new MemoryReplayStore(),
      ttlSeconds: 60,
      now: () => now,
      ...FAST,
    });
    const payload = await solve(await c.createChallenge());
    now = new Date('2026-12-08T10:01:00Z');
    expect(await c.verify(payload)).toBe(false);
  });

  it('firma manipulada, nonce cambiado o firma de otro reto: rechazado', async () => {
    const c = captcha();
    const a = decode(await solve(await c.createChallenge()));
    const b = decode(await solve(await c.createChallenge()));
    const tamper = (fn: (data: ReturnType<typeof decode>) => void) => {
      const copy = structuredClone(a);
      fn(copy);
      return encode(copy);
    };
    const cases: [string, string][] = [
      ['firma a ceros', tamper((d) => (d.challenge.signature = '0'.repeat(64)))],
      ['firma de otro reto', tamper((d) => (d.challenge.signature = b.challenge.signature))],
      [
        'nonce de otro reto',
        tamper((d) => (d.challenge.parameters.nonce = b.challenge.parameters.nonce)),
      ],
      ['sal cambiada', tamper((d) => (d.challenge.parameters.salt = b.challenge.parameters.salt))],
      ['clave de otro reto', tamper((d) => (d.solution.derivedKey = b.solution.derivedKey))],
      ['clave inventada', tamper((d) => (d.solution.derivedKey = '00'.repeat(32)))],
    ];
    for (const [name, payload] of cases) expect(await c.verify(payload), name).toBe(false);
    // El payload auténtico sigue valiendo (los intentos fallidos no lo gastan).
    expect(await c.verify(encode(a))).toBe(true);
  });

  it('el contador de la solución es informativo: lo que se comprueba es la clave derivada, y el reto se gasta igual', async () => {
    // Con keySignature (protocolo v2), la verificación compara la clave derivada firmada; cambiar
    // solo el contador no sirve para resolver sin trabajo, y el nonce queda gastado.
    const c = captcha();
    const a = decode(await solve(await c.createChallenge()));
    const otherCounter = structuredClone(a);
    otherCounter.solution.counter += 1;
    expect(await c.verify(encode(otherCounter))).toBe(true);
    expect(await c.verify(encode(a))).toBe(false);
  });

  it('un coste manipulado (1e9) se rechaza sin hacer el trabajo (sin DoS de CPU)', async () => {
    const c = captcha();
    const data = decode(await solve(await c.createChallenge()));
    data.challenge.parameters.cost = 1_000_000_000;
    const started = performance.now();
    expect(await c.verify(encode(data))).toBe(false);
    expect(performance.now() - started).toBeLessThan(2_000);
  });

  it('payloads basura no lanzan', async () => {
    const c = captcha();
    for (const payload of ['%%%', 'x'.repeat(100_000), encode(null), encode({ challenge: {} })]) {
      expect(await c.verify(payload)).toBe(false);
    }
  });
});

// ---------------------------------------------------------------------------
// BACKEND_ENABLED

describe('QA WP3 · interruptor BACKEND_ENABLED', () => {
  const backend = [
    '/api',
    '/api/',
    '/API/altcha/challenge',
    '/Api/Altcha/Challenge',
    '//api/altcha/challenge',
    '///admin',
    '/api//altcha/challenge',
    '/%61pi/altcha/challenge',
    '/%41PI/x',
    '/api%2Faltcha%2Fchallenge',
    '/api%2faltcha',
    '/%2Fapi/x',
    '/api%5Cx',
    '/api\\x',
    '/api.',
    '/api.json',
    '/admin',
    '/admin/',
    '/ADMIN',
    '/Admin/Login',
    '/admin.',
    '/admin%2F',
    '/%61dmin',
    '/admin/x/y',
  ];
  const publicPaths = [
    '/',
    '/apix',
    '/administrator',
    '/apiario',
    '/banda',
    '/en/',
    '/img/api.webp',
  ];

  for (const path of backend) {
    it(`apagado: ${path} → 404 sin llegar a la ruta`, async () => {
      const next = vi.fn(async () => new Response('backend'));
      const gate = backendGate(() => false);
      const response = (await gate(
        { url: new URL(`${ORIGIN}${path}`) } as unknown as APIContext,
        next,
      )) as Response;
      expect(isBackendPath(new URL(`${ORIGIN}${path}`).pathname)).toBe(true);
      expect(response.status).toBe(404);
      expect(response.headers.get('cache-control')).toBe('no-store');
      expect(response.headers.get('set-cookie')).toBeNull();
      expect(next).not.toHaveBeenCalled();
    });
  }

  for (const path of publicPaths) {
    it(`apagado: ${path} sigue siendo público`, () => {
      expect(isBackendPath(new URL(`${ORIGIN}${path}`).pathname)).toBe(false);
    });
  }
});

// ---------------------------------------------------------------------------
// GitHubRepoStorage

const JPG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x4a, 0x46, 0x49, 0x46]);
const PDF = new TextEncoder().encode('%PDF-1.7\n');
const TOKEN = 'github_pat_QA_NO_DEBE_SALIR';

function mockGitHub(status = 201, init: { throws?: Error } = {}) {
  const calls: { url: string; method: string; body: string | undefined }[] = [];
  const fetchMock = vi.fn(async (url: string | URL | Request, options?: RequestInit) => {
    calls.push({
      url: String(url),
      method: options?.method ?? 'GET',
      body: options?.body as string,
    });
    if (init.throws) throw init.throws;
    return new Response(JSON.stringify({ commit: { sha: 'c0ffee' }, sha: 'abc' }), { status });
  });
  const log = vi.fn();
  const storage = new GitHubRepoStorage({
    token: TOKEN,
    repo: 'J4DV3R/a49_epk',
    branch: 'qa-branch',
    fetch: fetchMock as typeof fetch,
    now: () => new Date('2026-12-08T10:00:00Z'),
    log,
  });
  return { storage, calls, fetchMock, log };
}

function statusOf(error: unknown): number {
  return error instanceof HttpError ? error.status : 500;
}

describe('QA WP3 · GitHubRepoStorage: tipos y rutas', () => {
  const image = (overrides: Partial<UploadInput>): UploadInput => ({
    kind: 'image',
    filename: 'foto.jpg',
    data: JPG,
    contentType: 'image/jpeg',
    ...overrides,
  });

  it('extensión .jpg que no es imagen, SVG con script, PDF falso, HTML: 415 sin llamar a GitHub', async () => {
    const { storage, fetchMock } = mockGitHub();
    const text = (s: string) => new TextEncoder().encode(s);
    const cases: UploadInput[] = [
      image({ data: text('<?php system($_GET[1]); ?>') }),
      image({ filename: 'x.svg', data: text('<svg><script>alert(1)</script></svg>') }),
      image({ filename: 'x.jpg', data: text('<svg onload="alert(1)"/>') }),
      image({ filename: 'x.html', data: text('<!doctype html><script>1</script>') }),
      image({ filename: 'x.gif', data: text('GIF89a') }),
      image({ filename: 'x.png', data: JPG, contentType: 'image/png' }),
      image({ contentType: 'image/svg+xml' }),
      image({ filename: 'x.pdf' }),
      { kind: 'document', filename: 'rider.pdf', version: '1', data: text('<html>no soy pdf') },
      // Un JPG con extensión .png (el tipo real manda), también como archivo descargable.
      { kind: 'document', filename: 'rider.png', version: '1', data: JPG },
      {
        kind: 'document',
        filename: 'rider.pdf',
        version: '1',
        data: PDF,
        contentType: 'text/html',
      },
      image({ filename: 'foto.jpg.php' }),
      image({ filename: 'foto' }),
    ];
    for (const input of cases) {
      const error = await storage.put(input).catch((e: unknown) => e);
      expect(statusOf(error), `${input.filename}`).toBeGreaterThanOrEqual(400);
      expect(statusOf(error), `${input.filename}`).toBeLessThan(500);
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('path traversal en el nombre y en name: la ruta siempre queda en src/assets/media/<año>/', async () => {
    const { storage, calls } = mockGitHub();
    const names = [
      '../../../etc/passwd.jpg',
      '/etc/passwd.jpg',
      'C:\\Windows\\System32\\x.jpg',
      '..\\..\\src\\pages\\index.jpg',
      '..%2F..%2Fsrc%2Fpages%2Fx.jpg',
      '．．／．．／x.jpg',
      '\u202Egpj.exe.jpg',
      'a\u0000b.jpg',
      `${'a'.repeat(10_000)}.jpg`,
      '🎸🎸.jpg',
    ];
    for (const filename of names) {
      await storage.put(image({ filename }));
      await storage.put(image({ filename: 'x.jpg', name: filename.replace(/\.jpg$/, '') }));
    }
    for (const { url } of calls) {
      const path = decodeURIComponent(url.split('/contents/')[1] ?? '');
      expect(path).toMatch(
        /^src\/assets\/media\/2026\/[0-9a-f]{12}-[a-z0-9]+(?:-[a-z0-9]+)*\.jpg$/,
      );
      expect(path.length).toBeLessThan(120);
      expect(url).toMatch(/^https:\/\/api\.github\.com\/repos\/J4DV3R\/a49_epk\/contents\//);
    }
  });

  it('versión de documento con traversal o rara: 400', async () => {
    const { storage, fetchMock } = mockGitHub();
    for (const version of [
      '../../x',
      '1/../../x',
      '1\\..',
      'v',
      '',
      '1..2',
      '1 2',
      '%2e%2e',
      'x'.repeat(21),
    ]) {
      const error = await storage
        .put({ kind: 'document', filename: 'rider.pdf', name: 'Rider', version, data: PDF })
        .catch((e: unknown) => e);
      expect(statusOf(error), version).toBe(400);
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('solo escribe en public/media/docs/<slug>-v<versión>.pdf', async () => {
    const { storage, calls } = mockGitHub();
    await storage.put({
      kind: 'document',
      filename: '../../../vercel.json.pdf',
      name: '../../vercel',
      version: 'V1.2',
      data: PDF,
    });
    const [first] = calls;
    expect(decodeURIComponent(first?.url.split('/contents/')[1] ?? '')).toBe(
      'public/media/docs/vercel-v1.2.pdf',
    );
    expect(JSON.parse(first?.body ?? '{}')).toMatchObject({ branch: 'qa-branch' });
    expect(JSON.parse(first?.body ?? '{}').sha).toBeUndefined();
  });

  it('[DEFECTO] un kind que no es de la lista (p. ej. "toString", "__proto__") da 400, no 500', () => {
    for (const kind of ['toString', '__proto__', 'constructor']) {
      let status = 0;
      try {
        planUpload({ kind: kind as 'image', filename: 'x.jpg', data: JPG });
      } catch (error) {
        status = statusOf(error);
      }
      expect(status, kind).toBe(400);
    }
  });

  it('borrar rutas fuera de las carpetas del panel: 400 sin llamar a GitHub', async () => {
    const { storage, fetchMock } = mockGitHub();
    const paths = [
      'src/assets/media/2026/../../../vercel.json',
      'src/assets/media/2026/abc-x.jpg/../../../../package.json',
      '/src/assets/media/2026/abc-x.jpg',
      'src/assets/media/2026/abc-x.jpg?ref=main',
      'src/assets/media/2026/abc-x.svg',
      'src/pages/index.astro',
      'public/img/banda-directo-800.webp',
      'public/media/docs/../../vercel.json',
      'public/media/docs/rider-v1.pdf/..',
      'src\\assets\\media\\2026\\abc-x.jpg',
      'src/assets/media/2026/ABC-X.JPG',
      'src/assets/media/2026/abc-x.jpg\u0000.astro',
      '.github/workflows/ci.yml',
    ];
    for (const path of paths) {
      const error = await storage.delete(path).catch((e: unknown) => e);
      expect(statusOf(error), path).toBe(400);
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('el token no aparece en errores, respuestas ni logs (fallos HTTP y de red)', async () => {
    for (const setup of [
      mockGitHub(500),
      mockGitHub(401),
      mockGitHub(403),
      mockGitHub(0, { throws: new TypeError('fetch failed') }),
    ]) {
      const error = await setup.storage.put(image({})).catch((e: unknown) => e);
      const response = await handle(
        { request: new Request(`${ORIGIN}/api/x`) },
        [],
        () => {
          throw error;
        },
        silent,
      );
      const seen = [
        String(error),
        JSON.stringify(error),
        await response.text(),
        JSON.stringify(setup.log.mock.calls),
      ].join('\n');
      expect(seen).not.toContain(TOKEN);
      expect(response.status).toBeGreaterThanOrEqual(500);
    }
    // El token solo viaja en la cabecera Authorization hacia api.github.com.
    const { storage, fetchMock } = mockGitHub();
    await storage.put(image({}));
    const [url, options] = fetchMock.mock.calls[0] ?? [];
    expect(String(url)).not.toContain(TOKEN);
    expect((options?.headers as Record<string, string>).Authorization).toBe(`Bearer ${TOKEN}`);
  });
});
