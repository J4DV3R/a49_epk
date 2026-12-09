import { expect, test } from '@playwright/test';

// QA WP8: con BACKEND_ENABLED=false y mail=false en el build estático, no aparece ningún
// formulario en portada ni existen los endpoints públicos, cron ni páginas de newsletter.
const WP8_CLOSED_ROUTES = [
  { method: 'POST', path: '/api/contact' },
  { method: 'POST', path: '/api/booking' },
  { method: 'POST', path: '/api/newsletter' },
  { method: 'POST', path: '/api/newsletter/confirm' },
  { method: 'POST', path: '/api/newsletter/unsubscribe' },
  { method: 'GET', path: '/api/cron/daily' },
  { method: 'GET', path: '/newsletter/confirmar' },
  { method: 'GET', path: '/newsletter/baja' },
] as const;

test('con correo apagado la portada no tiene formularios y no deja cookies', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('form')).toHaveCount(0);
  expect(await page.context().cookies()).toEqual([]);
});

test('con backend y correo apagados los endpoints y páginas de WP8 dan 404 sin cookies', async ({
  request,
}) => {
  for (const route of WP8_CLOSED_ROUTES) {
    if (route.method === 'POST') {
      const response = await request.post(route.path, { maxRedirects: 0, data: {} });
      // El servidor estático responde 405 a POST; el middleware con BACKEND_ENABLED=false da 404.
      expect([404, 405], `${route.method} ${route.path}`).toContain(response.status());
      expect(response.headers()['set-cookie'], `${route.method} ${route.path}`).toBeUndefined();
    } else {
      const response = await request.get(route.path, { maxRedirects: 0 });
      expect(response.status(), `${route.method} ${route.path}`).toBe(404);
      expect(response.headers()['set-cookie'], `${route.method} ${route.path}`).toBeUndefined();
    }
  }
});
