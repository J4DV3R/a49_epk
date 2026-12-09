import { expect, test } from '@playwright/test';

/**
 * QA WP9 · Bloques de portada y módulos nuevos. Hoy no hay noticias, galerías ni archivos o bios
 * aprobados del EPK: esos módulos no existen en ningún sitio (rutas, menú, pie, sitemap, feeds).
 * Sus vistas se prueban con datos en los unitarios (`src/modules/{news,gallery,epk}`).
 */

test.describe('WP9 · Portada con bloques de los módulos', () => {
  test('banda, último concierto y cita de prensa, cada uno con enlace a su página', async ({
    page,
  }) => {
    await page.goto('/');
    await expect(page.locator('.scrollcue')).toHaveAttribute('href', '#contenido-inicio');
    const ids = await page
      .locator('#contenido-inicio > section')
      .evaluateAll((sections) => sections.map((s) => s.id));
    expect(ids).toEqual(['inicio-banda', 'inicio-concierto', 'inicio-prensa']);

    const band = page.locator('#inicio-banda');
    await expect(band.getByRole('heading', { name: 'La banda' })).toBeAttached();
    await expect(band.locator('p.lead')).toContainText('A-49 es una banda de Sevilla');
    await expect(band.getByRole('link', { name: 'Conoce a la banda' })).toHaveAttribute(
      'href',
      '/banda/',
    );

    const concert = page.locator('#inicio-concierto');
    await expect(concert).toContainText('Último concierto');
    await expect(
      concert.locator('a[href="/conciertos/fun-club-2026-12-04/"]').first(),
    ).toBeAttached();
    await expect(concert.locator('[data-lightbox]')).toHaveCount(0);
    await expect(concert.getByRole('link', { name: 'Ver todos los conciertos' })).toHaveAttribute(
      'href',
      '/conciertos/',
    );

    const press = page.locator('#inicio-prensa');
    await expect(press.locator('blockquote')).toContainText('Por el gran apoyo');
    await expect(
      press.locator('a[href="https://bolosur.substack.com/p/a-49-la-union-ante-el-caos"]'),
    ).toBeAttached();
    await expect(press.getByRole('link', { name: 'Prensa' })).toHaveAttribute('href', '/prensa/');
  });

  test('las imágenes de los bloques cargan en diferido (no compiten con el logo)', async ({
    page,
  }) => {
    await page.goto('/');
    const loading = await page
      .locator('#contenido-inicio img')
      .evaluateAll((imgs) => imgs.map((img) => img.getAttribute('loading')));
    expect(loading.length).toBeGreaterThan(0);
    expect(loading.every((value) => value === 'lazy')).toBe(true);
  });
});

test.describe('WP9 · Módulos vacíos ausentes', () => {
  const ABSENT = [
    '/noticias/',
    '/noticias/rss.xml',
    '/galeria/',
    '/epk/',
    '/epk/a49-kit-de-prensa.zip',
  ];

  for (const path of ABSENT) {
    test(`${path} no existe`, async ({ request }) => {
      expect((await request.get(path)).status()).toBe(404);
    });
  }

  test('ni en el menú, ni en el pie, ni en el sitemap, ni como feed', async ({ page, request }) => {
    await page.goto('/');
    const links = await page
      .locator('a[href]')
      .evaluateAll((as) => as.map((a) => a.getAttribute('href') ?? ''));
    for (const path of ['/noticias/', '/galeria/', '/epk/']) expect(links).not.toContain(path);
    await expect(page.locator('link[type="application/rss+xml"]')).toHaveCount(0);
    const sitemap = await (await request.get('/sitemap-es.xml')).text();
    expect(sitemap).not.toMatch(/noticias|galeria|\/epk/);
  });
});
