import type { APIContext } from 'astro';
import { ALTCHA_HMAC_KEY } from 'astro:env/server';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { AltchaCaptcha, MemoryReplayStore, setCaptcha } from '../adapters/captcha';
import * as route from '../../pages/api/altcha/challenge';

// Sin base de datos: el rate limit y el anti-replay usan memoria.
vi.mock('../db', () => ({
  isDatabaseConfigured: () => false,
  getDb: () => {
    throw new Error('sin base de datos en esta prueba');
  },
}));

// Las pruebas de las rutas viven aquí: en `src/pages` serían páginas.
const call = (ip: string) => {
  const url = new URL('https://a49.test/api/altcha/challenge');
  return route.GET({ request: new Request(url), url, clientAddress: ip } as APIContext);
};

beforeAll(() => {
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => setCaptcha(undefined));

describe('GET /api/altcha/challenge', () => {
  it('es una ruta bajo demanda', () => {
    expect(route.prerender).toBe(false);
  });

  it('devuelve un reto firmado, sin cookies ni caché', async () => {
    setCaptcha(
      new AltchaCaptcha({
        hmacKey: 'k',
        replay: new MemoryReplayStore(),
        cost: 1,
        counter: [1, 20],
      }),
    );
    const response = await call('198.51.100.1');
    expect(response.status).toBe(200);
    expect(response.headers.get('Set-Cookie')).toBeNull();
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    const body = (await response.json()) as {
      parameters: { algorithm: string };
      signature: string;
    };
    expect(body.parameters.algorithm).toBe('PBKDF2/SHA-256');
    expect(body.signature).toMatch(/^[0-9a-f]{64}$/);
  });

  it('limita a 30 retos por minuto y por IP', async () => {
    setCaptcha(
      new AltchaCaptcha({
        hmacKey: 'k',
        replay: new MemoryReplayStore(),
        cost: 1,
        counter: [1, 20],
      }),
    );
    for (let i = 0; i < 30; i++) expect((await call('198.51.100.2')).status).toBe(200);
    const blocked = await call('198.51.100.2');
    expect(blocked.status).toBe(429);
    expect(Number(blocked.headers.get('Retry-After'))).toBeGreaterThan(0);
    expect((await call('198.51.100.3')).status).toBe(200);
  });

  it.skipIf(Boolean(ALTCHA_HMAC_KEY))('sin ALTCHA_HMAC_KEY responde 503', async () => {
    const response = await call('198.51.100.4');
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: 'unavailable' });
  });
});
