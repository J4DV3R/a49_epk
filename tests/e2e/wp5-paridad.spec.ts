import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { publishingProblem } from '../../src/core/seo/guards';

function expectedMainJsonLd(): Record<string, unknown> {
  const raw = readFileSync(
    new URL('../../src/core/seo/jsonld/__fixtures__/main-d8abd88.jsonld.json', import.meta.url),
    'utf8',
  );
  const parsed = JSON.parse(raw) as { event: { startDate: string }[] };
  for (const event of parsed.event) event.startDate = event.startDate.slice(0, 10);
  return parsed;
}

test.describe('WP5 · Paridad de la portada (Hito 1)', () => {
  test('estructura, textos, conciertos, JSON-LD y sin datos prohibidos', async ({ page }) => {
    const response = await page.goto('/');
    expect(response?.status()).toBe(200);
    const html = (await response?.text()) ?? '';
    expect(publishingProblem(html)).toBeUndefined();

    // Un solo <main>, un solo <h1> con logo accesible y sin pie de página en Hito 1
    await expect(page.locator('main')).toHaveCount(1);
    await expect(page.locator('h1')).toHaveCount(1);
    await expect(page.locator('h1 img')).toHaveAttribute('alt', '');
    await expect(page.locator('h1 .sr-only')).toHaveText('A-49 · Banda de rock de Sevilla');
    await expect(page.locator('.site-footer')).toHaveCount(0);

    // Secciones esperadas y contenido literal
    for (const text of [
      'La banda',
      'Seis formas de',
      'Un sonido',
      'Del ensayo',
      'El primer paso',
      'Conciertos',
      'Contacto y',
      'Nos vemos en directo',
    ]) {
      await expect(page.getByRole('heading', { name: text })).toBeVisible();
    }

    // 6 retratos
    await expect(page.locator('.six .member')).toHaveCount(6);

    // Conciertos: bloque de próximos oculto; 2 pasados sin Entradas
    await expect(page.locator('#gigs-next')).toHaveCount(0);
    await expect(page.locator('#gigs-past .gig')).toHaveCount(2);
    await expect(page.locator('#gigs-past')).toContainText('Fun Club');
    await expect(page.locator('#gigs-past')).toContainText('Sala Malandar');
    await expect(page.locator('#gigs-past')).not.toContainText('Entradas');

    // JSON-LD equivalente al fixture de main (con startDate solo con fecha)
    const jsonldText = await page.locator('script[type="application/ld+json"]').textContent();
    expect(JSON.parse(jsonldText ?? '{}')).toEqual(expectedMainJsonLd());

    // Sin desbordamiento horizontal
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(overflow).toBe(false);
  });

  test('botón "Ver correo", visor de carteles, menú y regla de viewport alto', async ({ page }) => {
    await page.goto('/');
    const viewportHeight = page.viewportSize()?.height ?? 0;

    if (viewportHeight > 2000) {
      await expect(page.locator('html')).not.toHaveClass(/\bjs\b/);
      const hiddenCount = await page
        .locator('.reveal')
        .evaluateAll((els) => els.filter((el) => getComputedStyle(el).opacity === '0').length);
      expect(hiddenCount).toBe(0);
    } else {
      await expect(page.locator('html')).toHaveClass(/\bjs\b/);

      // Menú: abre, marca aria-expanded y cierra con Escape devolviendo el foco
      const toggle = page.locator('#menu-toggle');
      const menu = page.locator('#menu');
      await expect(toggle).toBeVisible();
      await expect(toggle).toHaveAttribute('aria-expanded', 'false');
      await toggle.click();
      await expect(menu).toHaveAttribute('open', '');
      await expect(toggle).toHaveAttribute('aria-expanded', 'true');
      await expect(menu.locator('a')).toHaveCount(7);
      await page.keyboard.press('Escape');
      await expect(menu).not.toHaveAttribute('open', '');
      await expect(toggle).toHaveAttribute('aria-expanded', 'false');
      await expect(toggle).toBeFocused();
    }

    // Visor de carteles
    const firstPoster = page.locator('.gig .poster').first();
    const lightbox = page.locator('#poster-view');
    await firstPoster.click();
    await expect(lightbox).toHaveAttribute('open', '');
    await lightbox.locator('[data-close]').click();
    await expect(lightbox).not.toHaveAttribute('open', '');

    // Botón "Ver correo" compone el mailto: en el cliente
    const mailButton = page.locator('#mail');
    await mailButton.click();
    const mailLink = page.locator('a#mail');
    await expect(mailLink).toHaveAttribute('href', /^mailto:[^@]+@[^@]+\.[^@]+$/);
    await expect(mailLink).toBeFocused();
  });

  test('página 404 accesible y con vuelta al inicio', async ({ page }) => {
    const response = await page.goto('/pagina-inexistente');
    expect(response?.status()).toBe(404);
    await expect(page.locator('h1')).toHaveText('404');
    await expect(page.getByText('Página no encontrada')).toBeVisible();
    await expect(page.locator('main a[href="/"]')).toHaveText('Volver al inicio');
  });
});
