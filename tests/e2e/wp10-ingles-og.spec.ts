import { expect, test } from '@playwright/test';

/**
 * QA WP10 · Inglés y OG. Sin textos en inglés de la banda no existe ninguna página `/en/` ni
 * selector de idioma (CU-08 queda latente). Cada concierto con cartel tiene su imagen OG.
 */

test.describe('WP10 · Sin inglés no hay /en/', () => {
  for (const path of ['/en/', '/en/band/', '/en/concerts/', '/en/press/', '/en/epk/']) {
    test(`${path} no existe`, async ({ request }) => {
      expect((await request.get(path)).status()).toBe(404);
    });
  }

  test('sin selector de idioma ni hreflang en inglés', async ({ page }) => {
    await page.goto('/conciertos/');
    await expect(page.locator('a[hreflang="en"], link[hreflang="en"]')).toHaveCount(0);
    await expect(page.locator('.menu-langs')).toHaveCount(0);
  });
});

test.describe('WP10 · Imagen OG por concierto (RF-41)', () => {
  for (const slug of ['fun-club-2026-12-04', 'malandar-2026-05-01']) {
    test(`${slug}: og:image propia, JPEG de 1200×630`, async ({ page, request }) => {
      await page.goto(`/conciertos/${slug}/`);
      const og = page.locator('meta[property="og:image"]');
      await expect(og).toHaveAttribute(
        'content',
        `https://whatthea49.vercel.app/og/conciertos/${slug}.jpg`,
      );
      await expect(page.locator('meta[property="og:image:width"]')).toHaveAttribute(
        'content',
        '1200',
      );
      await expect(page.locator('meta[property="og:image:height"]')).toHaveAttribute(
        'content',
        '630',
      );
      await expect(page.locator('meta[property="og:image:alt"]')).toHaveAttribute(
        'content',
        /^Cartel del concierto en /,
      );

      const image = await request.get(`/og/conciertos/${slug}.jpg`);
      expect(image.status()).toBe(200);
      expect(image.headers()['content-type']).toContain('image/jpeg');
      const bytes = await image.body();
      expect([...bytes.subarray(0, 3)]).toEqual([0xff, 0xd8, 0xff]);
    });
  }

  test('el resto de páginas sigue con la imagen OG de la web', async ({ page }) => {
    await page.goto('/prensa/');
    await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
      'content',
      'https://whatthea49.vercel.app/og/web.jpg',
    );
  });

  test('la imagen para compartir y el logo en JPG salen de la biblioteca', async ({ request }) => {
    for (const [path, width, height] of [
      ['/og/web.jpg', 1200, 630],
      ['/og/logo.jpg', 1080, 1080],
    ] as const) {
      const image = await request.get(path);
      expect(image.status(), path).toBe(200);
      expect(image.headers()['content-type'], path).toContain('image/jpeg');
      const bytes = await image.body();
      expect([...bytes.subarray(0, 3)], path).toEqual([0xff, 0xd8, 0xff]);
      // Medidas en el marcador SOF0/SOF2 del JPG.
      let i = 2;
      while (i < bytes.length && !(bytes[i + 1] === 0xc0 || bytes[i + 1] === 0xc2)) {
        i += 2 + bytes.readUInt16BE(i + 2);
      }
      expect([bytes.readUInt16BE(i + 7), bytes.readUInt16BE(i + 5)], path).toEqual([width, height]);
    }
  });
});
