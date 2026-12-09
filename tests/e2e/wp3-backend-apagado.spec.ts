import { expect, test } from '@playwright/test';

// QA WP3: en la parte estática (lo que sirve Vercel sin funciones, y la vista previa), el
// backend no existe: /api y /admin dan 404 en todas sus variantes y nada pone cookies.
const BACKEND = [
  '/api/altcha/challenge',
  '/api/altcha/challenge/',
  '/API/altcha/challenge',
  '/%61pi/altcha/challenge',
  '/api%2Faltcha%2Fchallenge',
  '/admin',
  '/admin/',
  '/ADMIN',
  '/admin;x',
  '/admin.',
];

test('con el backend apagado, /api y /admin dan 404 sin cookies', async ({ request }) => {
  for (const path of BACKEND) {
    const response = await request.get(path, { maxRedirects: 0 });
    expect(response.status(), path).toBe(404);
    expect(response.headers()['set-cookie'], path).toBeUndefined();
  }
});

test('las respuestas de la parte pública no llevan Set-Cookie', async ({ request }) => {
  for (const path of ['/', '/robots.txt', '/sitemap.xml', '/no-existe']) {
    const response = await request.get(path);
    expect(response.headers()['set-cookie'], path).toBeUndefined();
  }
});
