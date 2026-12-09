import type { APIContext } from 'astro';
import { describe, expect, it, vi } from 'vitest';
import { resolveStorageBranch } from '../adapters/storage/branch';
import {
  isBackendPath,
  isCrossSiteRequest,
  noStoreForBackend,
  originCheck,
  parseBackendEnabled,
} from './backendGate';
import { createIpHasher, networkKey } from './ipHash';
import { handle } from './pipeline';
import { json, redirect } from './responses';
import { MemoryRateLimitStore, rateLimit } from './steps/rateLimit';

const ORIGIN = 'https://a49.test';

describe('clave de red para el rate limit (IPv6 por /64)', () => {
  it.each([
    ['203.0.113.7', '203.0.113.7'],
    ['::ffff:203.0.113.7', '203.0.113.7'],
    ['::FFFF:cb00:7107', '203.0.113.7'],
    ['2001:db8:1:1::1', '2001:db8:1:1::/64'],
    ['2001:0db8:0001:0001:ffff:0:0:9', '2001:db8:1:1::/64'],
    ['[2001:db8:1:2::1]', '2001:db8:1:2::/64'],
    ['fe80::1%eth0', 'fe80:0:0:0::/64'],
    ['::1', '0:0:0:0::/64'],
    ['unknown', 'unknown'],
  ])('%s → %s', (ip, key) => {
    expect(networkKey(ip)).toBe(key);
  });

  it('una IPv4 mapeada comparte contador con la IPv4', async () => {
    const step = rateLimit({
      bucket: 'b',
      limit: 1,
      windowSeconds: 60,
      store: new MemoryRateLimitStore(),
      hasher: createIpHasher('s'),
    });
    const call = (ip: string) =>
      handle({ request: new Request(`${ORIGIN}/api/x`), clientAddress: ip }, [step], () =>
        json({}),
      );
    expect((await call('198.51.100.9')).status).toBe(200);
    expect((await call('::ffff:198.51.100.9')).status).toBe(429);
    expect((await call('2001:db8:9:9::1')).status).toBe(200);
    expect((await call('2001:db8:9:a::1')).status).toBe(200);
  });
});

describe('cuerpo con tope de bytes', () => {
  const streamed = (text: string, type: string) =>
    new Request(`${ORIGIN}/api/x`, {
      method: 'POST',
      headers: { 'content-type': type },
      body: new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(new TextEncoder().encode(text));
          controller.close();
        },
      }),
      duplex: 'half',
    } as RequestInit);
  const read = (request: Request) =>
    handle({ request }, [], async (ctx) => json(await ctx.body()), { maxBodyBytes: 100 });

  it('corta con 413 los cuerpos en streaming que superan el tope', async () => {
    expect(
      (await read(streamed(JSON.stringify({ a: 'x'.repeat(200) }), 'application/json'))).status,
    ).toBe(413);
    expect(
      (await read(streamed(`a=${'x'.repeat(200)}`, 'application/x-www-form-urlencoded'))).status,
    ).toBe(413);
  });

  it('dentro del tope, los formularios se leen igual', async () => {
    const response = await read(streamed('a=1&a=2&b=3', 'application/x-www-form-urlencoded'));
    expect(await response.json()).toEqual({ a: ['1', '2'], b: '3' });
  });
});

describe('no-store en todas las respuestas del backend', () => {
  it('redirect() lleva no-store y la redirección de Response.redirect también', async () => {
    const own = redirect('/gracias');
    expect([own.status, own.headers.get('location'), own.headers.get('cache-control')]).toEqual([
      303,
      '/gracias',
      'no-store',
    ]);
    const native = await handle({ request: new Request(`${ORIGIN}/api/x`) }, [], () =>
      Response.redirect(`${ORIGIN}/gracias`, 302),
    );
    expect(native.status).toBe(302);
    expect(native.headers.get('location')).toBe(`${ORIGIN}/gracias`);
    expect(native.headers.get('cache-control')).toBe('no-store');
  });

  it('el middleware pone no-store en /api y /admin, y no toca la web pública', async () => {
    const step = noStoreForBackend();
    const context = (path: string) => ({ url: new URL(`${ORIGIN}${path}`) }) as APIContext;
    const api = await step(context('/admin/login'), async () =>
      Response.redirect(`${ORIGIN}/admin`, 302),
    );
    expect(api?.headers.get('cache-control')).toBe('no-store');
    const page = await step(context('/'), async () => new Response('portada'));
    expect(page?.headers.get('cache-control')).toBeNull();
  });
});

describe('comprobación de origen (sustituye a security.checkOrigin)', () => {
  const request = (method: string, headers: Record<string, string>) =>
    new Request(`${ORIGIN}/api/x`, { method, headers });

  it('rechaza peticiones de otro sitio que modifican datos, sea cual sea el tipo', () => {
    const url = new URL(`${ORIGIN}/api/x`);
    const json = { 'content-type': 'application/json' };
    expect(isCrossSiteRequest(request('POST', { ...json, origin: 'https://evil.test' }), url)).toBe(
      true,
    );
    expect(isCrossSiteRequest(request('DELETE', { 'sec-fetch-site': 'cross-site' }), url)).toBe(
      true,
    );
    expect(isCrossSiteRequest(request('POST', { 'sec-fetch-site': 'same-site' }), url)).toBe(true);
    expect(isCrossSiteRequest(request('POST', { origin: ORIGIN }), url)).toBe(false);
    expect(isCrossSiteRequest(request('POST', { 'sec-fetch-site': 'same-origin' }), url)).toBe(
      false,
    );
    expect(isCrossSiteRequest(request('POST', {}), url)).toBe(false);
    expect(isCrossSiteRequest(request('GET', { origin: 'https://evil.test' }), url)).toBe(false);
  });

  it('responde 403 con no-store en las rutas bajo demanda y no mira las prerenderizadas', async () => {
    const next = vi.fn(async () => new Response('ok'));
    const evil = request('POST', { origin: 'https://evil.test' });
    const context = (isPrerendered: boolean) =>
      ({ request: evil, url: new URL(`${ORIGIN}/api/x`), isPrerendered }) as APIContext;
    const blocked = await originCheck()(context(false), next);
    expect(blocked?.status).toBe(403);
    expect(blocked?.headers.get('cache-control')).toBe('no-store');
    expect(next).not.toHaveBeenCalled();
    expect((await originCheck()(context(true), next))?.status).toBe(200);
  });
});

describe('interruptor: valores y rutas', () => {
  it('solo "true" enciende el backend; un valor no válido lo apaga y avisa', () => {
    const warn = vi.fn();
    expect(parseBackendEnabled('true', warn)).toBe(true);
    expect(parseBackendEnabled(' TRUE ', warn)).toBe(true);
    expect(parseBackendEnabled(undefined, warn)).toBe(false);
    expect(parseBackendEnabled('', warn)).toBe(false);
    expect(parseBackendEnabled('false', warn)).toBe(false);
    expect(warn).not.toHaveBeenCalled();
    expect(parseBackendEnabled('ture', warn)).toBe(false);
    expect(parseBackendEnabled('1', warn)).toBe(false);
    expect(warn).toHaveBeenCalledTimes(2);
  });

  it.each(['/admin;x', '/api;jsessionid=1/altcha', '/%3Badmin', '/admin%3Bx/login'])(
    '%s es del backend (";" separa parámetros)',
    (path) => {
      expect(isBackendPath(path)).toBe(path !== '/%3Badmin');
    },
  );
});

describe('rama del almacén (nunca main por accidente)', () => {
  it('sin GITHUB_BRANCH explícita, el almacenamiento queda desactivado', () => {
    expect(resolveStorageBranch({}).branch).toBeNull();
    expect(resolveStorageBranch({ GITHUB_BRANCH: ' ' }).branch).toBeNull();
  });

  it('en producción usa la rama indicada', () => {
    expect(resolveStorageBranch({ GITHUB_BRANCH: 'main', VERCEL_ENV: 'production' })).toEqual({
      branch: 'main',
    });
  });

  it('en una vista previa solo escribe en su propia rama', () => {
    const preview = { VERCEL_ENV: 'preview', VERCEL_GIT_COMMIT_REF: 'feat/x' };
    expect(resolveStorageBranch({ ...preview, GITHUB_BRANCH: 'main' }).branch).toBeNull();
    expect(resolveStorageBranch({ ...preview, GITHUB_BRANCH: 'feat/x' })).toEqual({
      branch: 'feat/x',
    });
  });
});
