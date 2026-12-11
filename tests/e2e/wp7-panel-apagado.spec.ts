import { expect, test } from '@playwright/test';

// QA WP7: con BACKEND_ENABLED apagado (build estático), las rutas del panel responden 404 sin
// cookies y los scripts de Preact no se cargan en la web pública.
const PANEL_PATHS = [
  '/admin/media',
  '/admin/bloques',
  '/admin/bloques/banda',
  '/admin/cuenta',
  '/admin/modulos',
  '/admin/usuarios',
  '/admin/auditoria',
  '/admin/concerts',
  '/admin/concerts/nuevo',
  '/admin/members',
  '/admin/press',
];

test('con el backend apagado, las rutas del panel de WP7 dan 404 sin cookies', async ({
  request,
}) => {
  for (const path of PANEL_PATHS) {
    const response = await request.get(path, { maxRedirects: 0 });
    expect(response.status(), path).toBe(404);
    expect(response.headers()['set-cookie'], path).toBeUndefined();
  }
});
