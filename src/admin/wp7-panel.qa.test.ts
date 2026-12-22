import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';
import { postJson, resolveErrorMessage } from '@core/auth/adminClient';
import { adminRequest } from './api';
import { buildAdminNav, filterModuleActions } from './navigation';

const NAV_LABELS = {
  overview: 'Resumen',
  sections: 'Textos de las páginas',
  media: 'Media',
  account: 'Mi cuenta',
  modules: 'Módulos',
  users: 'Usuarios',
  audit: 'Auditoría',
};

const MODULES = [
  { key: 'concerts', label: 'Conciertos' },
  { key: 'members', label: 'Banda' },
  { key: 'newsletter', label: 'Newsletter' },
  { key: 'subscribers', label: 'Suscriptores' },
];

describe('WP7 · visibilidad del panel por rol (ADR-0002 §2.2)', () => {
  it('oculta módulos, usuarios, auditoría, newsletter y suscriptores a un editor', () => {
    const editorHrefs = buildAdminNav('editor', MODULES, NAV_LABELS).map((item) => item.href);
    expect(editorHrefs).toEqual([
      '/admin',
      '/admin/concerts',
      '/admin/members',
      '/admin/bloques',
      '/admin/media',
      '/admin/cuenta',
    ]);
    for (const forbidden of [
      '/admin/modulos',
      '/admin/usuarios',
      '/admin/auditoria',
      '/admin/newsletter',
      '/admin/subscribers',
    ]) {
      expect(editorHrefs).not.toContain(forbidden);
    }

    const adminHrefs = buildAdminNav('admin', MODULES, NAV_LABELS).map((item) => item.href);
    expect(adminHrefs).toEqual([
      '/admin',
      '/admin/concerts',
      '/admin/members',
      '/admin/newsletter',
      '/admin/subscribers',
      '/admin/bloques',
      '/admin/media',
      '/admin/cuenta',
      '/admin/modulos',
      '/admin/usuarios',
      '/admin/auditoria',
    ]);
  });

  it('filtra acciones de admin.ts según rol', () => {
    const actions = [
      {
        key: 'export',
        label: { es: 'Exportar' },
        endpoint: '/api/admin/sub/export',
        adminOnly: true,
      },
      { key: 'preview', label: { es: 'Previsualizar' }, endpoint: '/api/admin/x/preview' },
    ];
    expect(filterModuleActions(actions, 'editor').map((a) => a.key)).toEqual(['preview']);
    expect(filterModuleActions(actions, 'admin').map((a) => a.key)).toEqual(['export', 'preview']);
  });
});

describe('WP7 · cliente HTTP y tokens de estilo del panel', () => {
  it('envía X-CSRF-Token en mutaciones y devuelve código y campos de error', async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(JSON.stringify({ ok: true }), { status: 200 }))
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ error: 'invalid', fields: ['slug'] }), { status: 400 }),
      );

    await adminRequest('/api/admin/members', {
      method: 'POST',
      body: { name: 'Ana' },
      csrfToken: 'csrf-123',
      fetchImpl: fetchMock,
    });
    const firstCall = fetchMock.mock.calls[0]?.[1];
    expect((firstCall?.headers as Record<string, string>)['X-CSRF-Token']).toBe('csrf-123');

    const fail = await adminRequest('/api/admin/members', {
      method: 'PATCH',
      body: { slug: '' },
      csrfToken: 'csrf-123',
      fetchImpl: fetchMock,
    });
    expect(fail).toEqual({ ok: false, status: 400, code: 'invalid', fields: ['slug'] });
  });

  it('panel.css no escribe colores literales fuera de tokens.css', () => {
    const css = readFileSync(
      fileURLToPath(new URL('./panel.css', import.meta.url)),
      'utf8',
    ).replace(/\/\*[\s\S]*?\*\//g, '');
    const colorLiteral =
      /#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch)\(|(?<![-\w])(?:white|black|red)(?![-\w])/gi;
    expect(css.match(colorLiteral)).toBeNull();
  });

  it('sin conexión, las pantallas de acceso enseñan el mensaje genérico', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    try {
      const res = await postJson('/api/auth/login', {});
      expect(res).toEqual({ ok: false, code: 'network' });
      expect(resolveErrorMessage('network', { generic: 'No se ha podido' })).toBe(
        'No se ha podido',
      );
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('sin conexión, adminRequest devuelve un error en vez de lanzar', async () => {
    const fetchImpl = vi.fn(async () => {
      throw new TypeError('Failed to fetch');
    });
    expect(await adminRequest('/api/admin/concerts', { fetchImpl })).toEqual({
      ok: false,
      status: 0,
      code: 'network',
    });
  });
});
