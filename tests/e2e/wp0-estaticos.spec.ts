// QA WP0: los estáticos de la web publicada siguen en las mismas URL y nada pone cookies.
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';

const publicDir = join(process.cwd(), 'public');
const list = (dir: string) => readdirSync(join(publicDir, dir)).map((f) => `/${dir}/${f}`);

// Rutas de producción (main) que deben seguir respondiendo igual.
const PROD_PATHS = [
  '/favicon.png',
  '/apple-touch-icon.png',
  '/og-image.jpg',
  '/robots.txt',
  '/sitemap.xml',
  '/googlefb0f0ec7056ec9a1.html',
  '/img/logo.jpg',
  '/fonts/bebas-neue-latin.woff2',
  '/fonts/quicksand-latin.woff2',
];

test('los estáticos responden 200 en las URL de producción y sin Set-Cookie', async ({
  request,
}) => {
  const paths = [...new Set([...PROD_PATHS, ...list('img'), ...list('fonts')])];
  expect(paths.length).toBeGreaterThanOrEqual(45);
  for (const path of paths) {
    const response = await request.get(path);
    expect(response.status(), path).toBe(200);
    expect(response.headers()['set-cookie'], path).toBeUndefined();
  }
});

test('el archivo de verificación de Google conserva su contenido', async ({ request }) => {
  const body = await (await request.get('/googlefb0f0ec7056ec9a1.html')).text();
  expect(body).toBe('google-site-verification: googlefb0f0ec7056ec9a1.html');
});

test('la portada no pone cookies en ninguna respuesta (documento y recursos)', async ({
  page,
  context,
}) => {
  const withCookie: string[] = [];
  page.on('response', async (response) => {
    if (await response.headerValue('set-cookie')) withCookie.push(response.url());
  });
  await page.goto('/', { waitUntil: 'networkidle' });
  expect(withCookie).toEqual([]);
  expect(await page.evaluate(() => document.cookie)).toBe('');
  expect(await context.cookies()).toEqual([]);
  expect(await page.evaluate(() => [localStorage.length, sessionStorage.length])).toEqual([0, 0]);
});
