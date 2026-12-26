import { expect, test } from '@playwright/test';

/**
 * QA WP9 · Bloques de portada y módulos nuevos. Hoy no hay noticias ni galerías: esos módulos no
 * existen en ningún sitio (rutas, menú, pie, sitemap, feeds); sus vistas se prueban con datos en
 * los unitarios (`src/modules/{news,gallery}`). El EPK solo tiene el rider técnico aprobado.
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
    // Ampliado (USR 2026-12-10): lo mismo que la ficha, y el nombre y el cartel llevan a ella.
    await expect(
      concert.getByRole('heading', { level: 2, name: 'A-49 y Mar de Plata en Fun Club' }),
    ).toBeAttached();
    await expect(concert).toContainText('Alameda de Hércules, 61, Sevilla');
    await expect(concert).toContainText('Apertura de puertas: 20:30');
    await expect(concert).toContainText('Entradas: 7 € online · 10 € en taquilla');
    await expect(concert).toContainText('Cartel: @33spacioblanco');
    await expect(concert.getByRole('link', { name: 'Entradas' })).toHaveCount(0);
    await expect(concert.getByRole('link', { name: 'Ver todos los conciertos' })).toHaveAttribute(
      'href',
      '/conciertos/',
    );

    const press = page.locator('#inicio-prensa');
    await expect(
      press.getByRole('heading', { level: 2, name: 'A-49, la unión ante el caos' }),
    ).toBeAttached();
    await expect(press.locator('blockquote')).toContainText('Por el gran apoyo');
    await expect(
      press.locator(
        'blockquote a[href="https://bolosur.substack.com/p/a-49-la-union-ante-el-caos"]',
      ),
    ).toBeAttached();
    await expect(press.getByRole('link', { name: 'Prensa' })).toHaveAttribute('href', '/prensa/');
    // Con su foto, como en /prensa (USR 2026-12-10).
    await expect(press.locator('img')).toHaveCount(1);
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
  const ABSENT = ['/noticias/', '/noticias/rss.xml', '/galeria/', '/epk/a49-kit-de-prensa.zip'];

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
    for (const path of ['/noticias/', '/galeria/']) expect(links).not.toContain(path);
    await expect(page.locator('link[type="application/rss+xml"]')).toHaveCount(0);
    const sitemap = await (await request.get('/sitemap-es.xml')).text();
    expect(sitemap).not.toMatch(/noticias|galeria/);
  });
});

test.describe('WP9 · EPK (CU-09)', () => {
  test('dossier y rider técnico con su PDF sin el correo, bajo el h1 y sin bios', async ({
    page,
    request,
  }) => {
    await page.goto('/epk/');
    await expect(
      page.getByRole('heading', { level: 1, name: 'Electronic Press Kit' }),
    ).toBeAttached();
    // Sin bios (el usuario quitó la bio corta el 2026-12-10).
    await expect(page.locator('#epk')).toHaveCount(0);
    await expect(page.locator('button[data-copy]')).toHaveCount(0);

    // Kit de prensa: solo el dossier, así que sin ZIP.
    const kit = page.locator('#kit');
    await expect(kit.getByRole('heading', { level: 2, name: 'Kit de prensa' })).toBeAttached();
    const dossier = kit.getByRole('link', { name: 'Descargar' });
    await expect(dossier).toHaveCount(1);
    await expect(dossier).toHaveAttribute('href', '/media/docs/dossier-a49.pdf');
    await expect(dossier).toHaveAttribute('download', 'dossier-a49.pdf');
    await expect(kit.getByText('Descargar todo (ZIP)')).toHaveCount(0);

    const block = page.locator('#tecnica');
    await expect(block.getByRole('heading', { level: 2, name: 'Rider técnico' })).toBeAttached();
    await expect(block.locator('.file-meta')).toHaveText(/^10-12-2026 · PDF · \d+(,\d)? MB$/);
    const download = block.getByRole('link', { name: 'Descargar' });
    await expect(download).toHaveAttribute('href', '/media/docs/a49-rider-tecnico.pdf');
    await expect(download).toHaveAttribute('download', 'a49-rider-tecnico.pdf');

    for (const path of ['/media/docs/a49-rider-tecnico.pdf', '/media/docs/dossier-a49.pdf']) {
      const pdf = await request.get(path);
      expect(pdf.status(), path).toBe(200);
      expect(pdf.headers()['content-type'], path).toContain('application/pdf');
      const bytes = await pdf.body();
      expect(bytes.subarray(0, 5).toString('latin1'), path).toBe('%PDF-');
      expect(bytes.includes('@gmail.com'), path).toBe(false);
      expect(bytes.includes('a49rockband'), path).toBe(false);
    }
  });
});
