import type { APIContext } from 'astro';
import { describe, expect, it, vi } from 'vitest';
import {
  backendGate,
  isAlwaysOnPath,
  isBackendPath,
  isPublicFormPath,
  normalizePath,
  parsePublicFormsEnabled,
  publicFormsGate,
} from './backendGate';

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

describe('interruptor de los formularios públicos (PUBLIC_FORMS_ENABLED)', () => {
  const context = (path: string) => ({ url: new URL(`https://a49.test${path}`) }) as APIContext;

  it.each([
    '/api/contact',
    '/api/booking',
    '/api/newsletter',
    '/api/newsletter/confirm',
    '/api/newsletter/unsubscribe',
    '/api/altcha/challenge',
    '/API/Contact',
    '//api//booking',
    '/%61pi/newsletter',
    '/api/%63ontact',
    '/\\api\\altcha/challenge',
    '/api;x/contact',
    '/api/contact;x',
    '/api/contact.json',
  ])('%s es de un formulario público', (path) => {
    expect(isPublicFormPath(path)).toBe(true);
  });

  it.each([
    '/api/auth/login',
    '/api/account',
    '/api/admin/modules',
    '/api/admin/newsletter/export',
    '/api/cron/daily',
    '/admin',
    '/api/contactos',
    '/contacto',
    '/newsletter/confirmar',
  ])('%s no es de un formulario público', (path) => {
    expect(isPublicFormPath(path)).toBe(false);
  });

  it('solo "true" lo enciende; una errata lo apaga y avisa', () => {
    const warn = vi.fn();
    expect(parsePublicFormsEnabled('true', warn)).toBe(true);
    expect(parsePublicFormsEnabled(' TRUE ', warn)).toBe(true);
    expect(parsePublicFormsEnabled(undefined, warn)).toBe(false);
    expect(parsePublicFormsEnabled('false', warn)).toBe(false);
    expect(warn).not.toHaveBeenCalled();
    expect(parsePublicFormsEnabled('si', warn)).toBe(false);
    expect(warn).toHaveBeenCalledOnce();
  });

  it('panel encendido y formularios apagados: los formularios dan 404 y el panel pasa', async () => {
    const next = vi.fn(async () => new Response('ruta'));
    const backend = backendGate(() => true);
    const forms = publicFormsGate(() => false);
    const run = async (path: string) => {
      const response = await backend(
        context(path),
        async () => (await forms(context(path), next)) as Response,
      );
      return response as Response;
    };
    for (const path of [
      '/api/contact',
      '/api/booking',
      '/api/newsletter',
      '/api/newsletter/confirm',
      '/api/altcha/challenge',
      '/API//Contact',
      '/%61pi/booking',
    ]) {
      const response = await run(path);
      expect(response.status, path).toBe(404);
      expect(response.headers.get('Cache-Control')).toBe('no-store');
    }
    expect(next).not.toHaveBeenCalled();
    for (const path of [
      '/admin',
      '/admin/login',
      '/api/auth/login',
      '/api/account',
      '/api/admin/modules',
    ]) {
      expect(await (await run(path)).text(), path).toBe('ruta');
    }
  });

  it('formularios encendidos: dejan pasar sus rutas', async () => {
    const next = vi.fn(async () => new Response('ruta'));
    const response = await publicFormsGate(() => true)(context('/api/contact'), next);
    expect(await response?.text()).toBe('ruta');
  });
});
