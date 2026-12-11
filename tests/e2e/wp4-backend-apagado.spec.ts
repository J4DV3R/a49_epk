import { expect, test } from '@playwright/test';

// QA WP4: con BACKEND_ENABLED apagado (build estático / vista previa sin backend),
// todas las rutas de acceso, cuentas, panel y API responden 404 y nunca ponen cookies.
const WP4_GET_PATHS = [
  '/admin',
  '/admin/login',
  '/admin/2fa',
  '/admin/invitacion',
  '/admin/restablecer',
  '/api/account/sessions',
  '/api/admin/users',
  '/api/admin/audit',
  '/api/admin/publish',
  '/api/admin/modules',
  '/api/admin/media',
  '/api/admin/media/usages',
  '/api/admin/sections',
  '/api/admin/gallery-items?gallery=fun-club',
];

const WP4_POST_PATHS = [
  '/api/auth/login',
  '/api/auth/2fa',
  '/api/auth/logout',
  '/api/auth/invite/accept',
  '/api/auth/password/reset',
];

test('con el backend apagado, las pantallas /admin/* y los endpoints de WP4 dan 404 sin cookies', async ({
  request,
}) => {
  for (const path of WP4_GET_PATHS) {
    const response = await request.get(path, { maxRedirects: 0 });
    expect(response.status(), `GET ${path}`).toBe(404);
    expect(response.headers()['set-cookie'], `GET ${path}`).toBeUndefined();
  }
  for (const path of WP4_POST_PATHS) {
    const response = await request.post(path, { maxRedirects: 0, data: {} });
    // El servidor estático responde 405 a POST; el middleware con BACKEND_ENABLED=false da 404.
    expect([404, 405], `POST ${path}`).toContain(response.status());
    expect(response.headers()['set-cookie'], `POST ${path}`).toBeUndefined();
  }
});
