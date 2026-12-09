import type { APIContext } from 'astro';
import { describe, expect, it, vi } from 'vitest';
import { backendGate, isAlwaysOnPath, isBackendPath, normalizePath } from './backendGate';

describe('interruptor del backend (BACKEND_ENABLED)', () => {
  it.each([
    '/api',
    '/api/altcha/challenge',
    '/admin',
    '/admin/',
    '/admin/login',
    '/API/altcha/challenge',
    '/Admin',
    '//api/x',
    '/%61pi/x',
    '/%2Fapi/x',
    '/\\admin',
    '/api.json',
  ])('%s es del backend', (path) => {
    expect(isBackendPath(path)).toBe(true);
  });

  it.each([
    '/',
    '/en/',
    '/apiario',
    '/administracion',
    '/en/admin',
    '/conciertos/api',
    '/%E0%A4%A',
  ])('%s no es del backend', (path) => {
    expect(isBackendPath(path)).toBe(false);
  });

  it('normaliza mayúsculas, barras repetidas y codificación', () => {
    expect(normalizePath('//API//Altcha')).toBe('/api/altcha');
    expect(normalizePath('/%61dmin')).toBe('/admin');
    expect(normalizePath('/%E0%A4%A')).toBe('/%e0%a4%a');
  });

  const context = (path: string) => ({ url: new URL(`https://a49.test${path}`) }) as APIContext;

  it('apagado: /api y /admin dan 404 sin llegar a la ruta', async () => {
    const next = vi.fn(async () => new Response('ruta'));
    const gate = backendGate(() => false);
    for (const path of ['/api/altcha/challenge', '/admin', '/ADMIN/login']) {
      const response = await gate(context(path), next);
      expect(response?.status).toBe(404);
      expect(await response?.text()).toBe('Not Found');
      expect(response?.headers.get('Cache-Control')).toBe('no-store');
      expect(response?.headers.get('Set-Cookie')).toBeNull();
    }
    expect(next).not.toHaveBeenCalled();
  });

  it('apagado: la web pública sigue igual', async () => {
    const next = vi.fn(async () => new Response('portada'));
    const response = await backendGate(() => false)(context('/'), next);
    expect(await response?.text()).toBe('portada');
  });

  it('apagado: solo el cron diario pasa (ruta exacta), para relanzar la publicación', async () => {
    const next = vi.fn(async () => new Response('cron'));
    const gate = backendGate(() => false);
    expect(await (await gate(context('/api/cron/daily'), next))?.text()).toBe('cron');
    expect(await (await gate(context('/API//cron/daily'), next))?.text()).toBe('cron');
    for (const path of [
      '/api/cron',
      '/api/cron/daily/x',
      '/api/cron/dailyx',
      '/api/cron/daily.json',
    ]) {
      expect(isAlwaysOnPath(path), path).toBe(false);
      expect((await gate(context(path), next))?.status, path).toBe(404);
    }
  });

  it('encendido: deja pasar el backend', async () => {
    const next = vi.fn(async () => new Response('ruta'));
    const response = await backendGate(() => true)(context('/api/altcha/challenge'), next);
    expect(await response?.text()).toBe('ruta');
  });
});
