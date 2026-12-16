// QA WP2: head SEO, sitemaps y robots generados, sin inglés mientras no haya textos.
// Actualizada el 16-12-2026 al dominio nuevo y a la web con varias páginas.
import { expect, test } from '@playwright/test';

const SITE = 'https://whatthea49.vercel.app';

test('la portada lleva canonical, Open Graph y Twitter, sin hreflang', async ({ page }) => {
  await page.goto('/');
  const attr = (selector: string, name: string) => page.locator(selector).getAttribute(name);
  expect(await attr('link[rel="canonical"]', 'href')).toBe(`${SITE}/`);
  expect(await attr('meta[property="og:url"]', 'content')).toBe(`${SITE}/`);
  expect(await attr('meta[property="og:image"]', 'content')).toBe(`${SITE}/og/web.jpg`);
  expect(await attr('meta[property="og:locale"]', 'content')).toBe('es_ES');
  expect(await attr('meta[name="twitter:card"]', 'content')).toBe('summary_large_image');
  await expect(page.locator('link[hreflang]')).toHaveCount(0);
  await expect(page.locator('meta[property="og:locale:alternate"]')).toHaveCount(0);
  const html = await page.content();
  expect(html).not.toMatch(/[\w.%+-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}/i);
  expect(html).not.toMatch(/A-?49\s+Sevilla/i);
});

test('robots.txt deja rastrear todo y apunta al índice de sitemaps', async ({ request }) => {
  const response = await request.get('/robots.txt');
  expect(response.status()).toBe(200);
  expect(await response.text()).toBe(`User-agent: *\nAllow: /\n\nSitemap: ${SITE}/sitemap.xml\n`);
});

test('sitemaps: índice con solo el español y URL absolutas, sin /en', async ({ request }) => {
  const index = await (await request.get('/sitemap.xml')).text();
  expect(index).toContain('<sitemapindex');
  expect([...index.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1])).toEqual([
    `${SITE}/sitemap-es.xml`,
  ]);
  const es = await (await request.get('/sitemap-es.xml')).text();
  const locs = [...es.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1] ?? '');
  expect(locs).toContain(`${SITE}/`);
  for (const loc of locs) {
    expect(loc.startsWith(`${SITE}/`), loc).toBe(true);
    expect(loc.endsWith('/'), loc).toBe(true);
    expect(loc.includes('/en/'), loc).toBe(false);
  }
  expect((await request.get('/sitemap-en.xml')).status()).toBe(404);
});

test('no se genera ninguna página en inglés sin textos de la banda', async ({ request }) => {
  for (const path of ['/en', '/en/']) {
    expect((await request.get(path)).status(), path).toBe(404);
  }
});
