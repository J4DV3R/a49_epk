import { expect, test, type Page } from '@playwright/test';

/**
 * QA WP11 · CSP y cabeceras (RNF-05, ADR-0004 §2). Cada página lleva en un <meta> la CSP con los
 * hashes de sus scripts y estilos, sin 'unsafe-inline' en scripts; la cabecera de `vercel.json`
 * añade `frame-ancestors` y HSTS. Recorriendo la web e interactuando no hay ninguna violación.
 */

const PAGES = [
  '/',
  '/banda/',
  '/conciertos/',
  '/conciertos/fun-club-2026-12-04/',
  '/prensa/',
  '/epk/',
  '/no-existe/',
];

async function watchViolations(page: Page): Promise<string[]> {
  const violations: string[] = [];
  page.on('console', (message) => {
    if (/Content[- ]Security[- ]Policy/i.test(message.text())) violations.push(message.text());
  });
  await page.exposeFunction('__cspViolation', (text: string) => violations.push(text));
  await page.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', (event) => {
      (window as unknown as { __cspViolation(text: string): void }).__cspViolation(
        `${event.violatedDirective} ${event.blockedURI} ${event.sourceFile}:${event.lineNumber}`,
      );
    });
  });
  return violations;
}

test.describe('WP11 · CSP', () => {
  for (const path of PAGES) {
    test(`${path}: CSP con hashes y sin violaciones`, async ({ page }) => {
      const violations = await watchViolations(page);
      const response = await page.goto(path);

      const meta = await page
        .locator('meta[http-equiv="content-security-policy"]')
        .getAttribute('content');
      const scriptSrc = /script-src([^;]*)/.exec(meta ?? '')?.[1] ?? '';
      expect(scriptSrc).toContain("'sha256-");
      expect(scriptSrc).not.toContain('unsafe-inline');
      expect(meta).toMatch(/style-src-elem 'self'[^;]*'sha256-/);
      expect(meta).toContain("style-src-attr 'unsafe-inline'");
      expect(meta).toContain("img-src 'self' data: https://i.ytimg.com");
      expect(meta).toContain('frame-src https://www.youtube-nocookie.com');
      expect(meta).toContain("object-src 'none'");

      const headers = response?.headers() ?? {};
      expect(headers['content-security-policy']).toContain("frame-ancestors 'none'");
      expect(headers['content-security-policy']).toContain(
        "img-src 'self' data: https://i.ytimg.com",
      );
      expect(headers['content-security-policy']).toContain(
        'frame-src https://www.youtube-nocookie.com',
      );
      expect(headers['strict-transport-security']).toContain('max-age=63072000');
      expect(headers['x-content-type-options']).toBe('nosniff');

      // Interacción: menú, scroll (revelados, rayas) y, si hay, visor y "Ver correo".
      await page.mouse.wheel(0, 2000);
      await page.waitForTimeout(150);
      const menu = page.locator('button[aria-controls]').first();
      if (await menu.isVisible()) {
        await menu.click();
        await page.keyboard.press('Escape');
      }
      const lightbox = page.locator('[data-lightbox]').first();
      if ((await lightbox.count()) > 0) {
        await lightbox.scrollIntoViewIfNeeded();
        await lightbox.click();
        await page.keyboard.press('Escape');
      }
      const mail = page.locator('[data-mail]').first();
      if ((await mail.count()) > 0 && (await mail.isVisible())) await mail.click();

      expect(violations).toEqual([]);
    });
  }

  test('un script inyectado en la página queda bloqueado', async ({ page }) => {
    const violations = await watchViolations(page);
    await page.goto('/');
    await page.evaluate(() => {
      const script = document.createElement('script');
      script.textContent = 'window.__inyectado = true';
      document.body.append(script);
    });
    await expect.poll(() => violations.length).toBeGreaterThan(0);
    expect(await page.evaluate(() => 'inyectado' in window || '__inyectado' in window)).toBe(false);
  });
});
