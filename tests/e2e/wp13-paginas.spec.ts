import { readFileSync } from 'node:fs';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { publishingProblem } from '../../src/core/seo/guards';
import { applyChanges } from '../../src/core/seo/jsonld/__fixtures__/changes';

/**
 * QA WP13 · Reparto en páginas (MVP). Sustituye a la paridad de la portada de una página (WP5):
 * cada página del mapa aprobado (ADR-0002 §3), CU-01 y CU-02, navegación sin JS, axe, viewport
 * alto, cero cookies y cero formularios con el correo apagado.
 */

const PAGES = [
  '/',
  '/banda/',
  '/conciertos/',
  '/conciertos/fun-club-2026-12-04/',
  '/conciertos/malandar-2026-05-01/',
  '/prensa/',
  '/epk/',
  '/contacto/',
] as const;

const NAV = ['Inicio', 'La banda', 'Conciertos', 'Prensa', 'EPK', 'Contacto'];
const NAV_PATHS: readonly string[] = [
  '/',
  '/banda/',
  '/conciertos/',
  '/prensa/',
  '/epk/',
  '/contacto/',
];

// El mismo JSON-LD esperado que las pruebas unitarias: el de main con los cambios con fuente.
function expectedMainJsonLd(): Record<string, unknown> {
  const raw = readFileSync(
    new URL('../../src/core/seo/jsonld/__fixtures__/main-d8abd88.jsonld.json', import.meta.url),
    'utf8',
  );
  return applyChanges(JSON.parse(raw));
}

async function jsonLdTypes(page: Page): Promise<string[]> {
  const text = await page.locator('script[type="application/ld+json"]').textContent();
  const doc = JSON.parse(text ?? '{}') as { '@type'?: string; '@graph'?: { '@type': string }[] };
  return doc['@graph'] ? doc['@graph'].map((n) => n['@type']) : [doc['@type'] ?? ''];
}

test.describe('WP13 · Páginas del MVP', () => {
  for (const path of PAGES) {
    test(`${path}: estructura, pie, sin datos prohibidos, cookies ni formularios`, async ({
      page,
    }) => {
      const response = await page.goto(path);
      expect(response?.status()).toBe(200);
      expect(publishingProblem((await response?.text()) ?? '')).toBeUndefined();

      await expect(page.locator('main')).toHaveCount(1);
      await expect(page.locator('h1')).toHaveCount(1);
      await expect(page.locator('form')).toHaveCount(0);
      expect(await page.context().cookies()).toEqual([]);

      // Pie con todas las páginas principales, la actual marcada
      const footerNav = page.locator('.site-footer nav a');
      await expect(footerNav).toHaveText(NAV);
      const current = page.locator('.site-footer nav a[aria-current="page"]');
      if (NAV_PATHS.includes(path)) {
        await expect(current).toHaveCount(1);
        await expect(current).toHaveAttribute('href', path);
      } else {
        await expect(current).toHaveCount(0);
      }

      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth,
      );
      expect(overflow).toBe(false);

      // Renderizador de Google: con viewport alto, nada queda oculto
      if ((page.viewportSize()?.height ?? 0) > 2000) {
        await expect(page.locator('html')).not.toHaveClass(/\bjs\b/);
        const hidden = await page
          .locator('.reveal')
          .evaluateAll((els) => els.filter((el) => getComputedStyle(el).opacity === '0').length);
        expect(hidden).toBe(0);
      }
    });

    test(`${path}: sin fallos de accesibilidad detectables con axe`, async ({ page }) => {
      // Sin animaciones: axe mediría el contraste de un texto a medio aparecer.
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.goto(path);
      const { violations } = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
        .analyze();
      expect(violations.map(({ id, nodes }) => ({ id, nodes: nodes.length }))).toEqual([]);
    });
  }

  test('portada: logo, cierre y JSON-LD de la banda; sin las secciones que se movieron', async ({
    page,
  }) => {
    await page.goto('/');
    await expect(page.locator('h1 img')).toHaveAttribute('alt', '');
    await expect(page.locator('h1 .sr-only')).toHaveText(
      'A-49 · Rock alternativo, flamenco y funk desde Sevilla',
    );
    await expect(page.getByRole('heading', { name: 'Nos vemos en directo' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Síguenos' })).toBeVisible();
    // "La banda" vuelve como bloque breve con enlace a /banda (WP9); las secciones completas no.
    for (const moved of ['Seis formas de', 'El primer paso', 'Contacto y']) {
      await expect(page.getByRole('heading', { name: moved })).toHaveCount(0);
    }
    // Hoy no hay conciertos futuros: ni línea de próximo concierto ni Entradas
    await expect(page.getByRole('link', { name: 'Entradas' })).toHaveCount(0);
    await expect(
      page
        .locator('#inicio-prensa')
        .getByRole('heading', { level: 2, name: 'A-49, la unión ante el caos' }),
    ).toBeVisible();
    const jsonld = await page.locator('script[type="application/ld+json"]').textContent();
    const { '@context': context, '@graph': graph } = JSON.parse(jsonld ?? '{}');
    expect({ '@context': context, ...graph[0] }).toEqual(expectedMainJsonLd());
    expect(graph[1]).toMatchObject({ '@type': 'WebSite', name: 'A-49' });
  });

  test('/banda: cuatro secciones, seis retratos y al final "El primer paso" con su raya', async ({
    page,
  }) => {
    await page.goto('/banda/');
    await expect(page.locator('h1')).toContainText('La banda');
    for (const text of ['Seis formas de', 'Un sonido', 'Del ensayo', 'El primer paso']) {
      await expect(page.getByRole('heading', { name: text })).toBeVisible();
    }
    await expect(page.locator('.portraits .member')).toHaveCount(6);
    await expect(page.locator('nav.nav a')).toHaveCount(5);
    await expect(page.locator('nav.nav a').last()).toHaveAttribute(
      'href',
      '#cronica-malandar-2026-05-01',
    );
    expect(await jsonLdTypes(page)).toEqual(['BreadcrumbList']);
  });

  test('CU-01: portada → conciertos → ficha, sin Entradas en un concierto pasado', async ({
    page,
  }) => {
    await page.goto('/');
    await page.locator('.site-footer nav').getByRole('link', { name: 'Conciertos' }).click();
    await expect(page).toHaveURL(/\/conciertos\/$/);
    const concertsDescription = await page
      .locator('meta[name="description"]')
      .getAttribute('content');
    expect(concertsDescription).toContain('historial de conciertos celebrados');
    expect(concertsDescription).not.toContain('próximas fechas con entradas');
    await expect(page.locator('#gigs-next')).toHaveCount(0);
    await expect(page.locator('#gigs-past .gig')).toHaveCount(2);
    const firstPoster = page.locator('#gigs-past .gig .poster img').first();
    await expect(firstPoster).toHaveAttribute('loading', 'eager');
    await expect(firstPoster).toHaveAttribute('fetchpriority', 'high');
    await page
      .locator('#gigs-past')
      .getByRole('link', { name: 'Malandar Music Club', exact: true })
      .click();
    await expect(page).toHaveURL(/\/conciertos\/malandar-2026-05-01\/$/);
    await expect(page.getByText('Concierto ya celebrado')).toBeVisible();
    await expect(page.locator('h1')).toHaveText('A-49 en Malandar Music Club');
    await expect(page.getByText('Apertura de puertas: 19:30')).toBeVisible();
    for (const band of ['A-49', 'Sierpes', 'Anthill', 'Eighteen Weeks']) {
      await expect(page.locator('.lineup')).toContainText(band);
    }
    await expect(page.getByRole('link', { name: 'Entradas' })).toHaveCount(0);
    // Precios del cartel (USR 2026-12-10), dirección con enlace al mapa y crédito del cartel.
    await expect(page.getByText('Entradas: 6 € online · 8 € en taquilla')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Calle Torneo, 43, Sevilla' })).toHaveAttribute(
      'href',
      /^https:\/\/www\.google\.com\/maps\/search\/\?api=1&query=Malandar/,
    );
    await expect(page.getByText('Cartel: @33spacioblanco')).toBeVisible();
    expect(await jsonLdTypes(page)).toEqual(['MusicEvent', 'BreadcrumbList']);
    const concertGraph = JSON.parse(
      (await page.locator('script[type="application/ld+json"]').textContent()) ?? '{}',
    ) as { '@graph'?: { '@type'?: string; performer?: unknown[] }[] };
    const musicEventNode = concertGraph['@graph']?.find((n) => n['@type'] === 'MusicEvent');
    expect(musicEventNode?.performer?.[0]).toEqual({
      '@type': 'MusicGroup',
      '@id': 'https://whatthea49.vercel.app/#banda',
      name: 'A-49',
    });
  });

  test('"El primer paso" en /banda con la cita de Bolosur y enlace a /prensa, que lleva su foto', async ({
    page,
  }) => {
    await page.goto('/conciertos/malandar-2026-05-01/');
    await expect(page.getByRole('heading', { name: 'El primer paso' })).toHaveCount(0);
    await expect(page.locator('blockquote')).toHaveCount(0);

    await page.goto('/banda/');
    const chronicle = page.locator('#cronica-malandar-2026-05-01');
    await expect(chronicle.locator('blockquote cite a')).toHaveAttribute(
      'href',
      'https://bolosur.substack.com/p/a-49-la-union-ante-el-caos',
    );
    await chronicle.getByRole('link', { name: 'Prensa' }).click();
    await expect(page).toHaveURL(/\/prensa\/$/);
    await expect(
      page.getByRole('heading', { level: 2, name: 'A-49, la unión ante el caos' }),
    ).toBeVisible();
    await expect(page.locator('blockquote')).toContainText('primer paso sobre un escenario');
    await expect(
      page.getByRole('img', { name: 'Primer concierto de A-49, en Malandar Music Club' }),
    ).toBeVisible();
  });

  test('CU-02: sin calendarios en la ficha de un concierto pasado; feed en /conciertos y .ics servidos', async ({
    page,
    request,
  }) => {
    // Los dos conciertos de las semillas ya pasaron: su ficha no ofrece ningún calendario
    // (USR 2026-12-10); los de un concierto futuro los cubre el test de <CalendarLinks>.
    await page.goto('/conciertos/fun-club-2026-12-04/');
    await expect(page.getByRole('group', { name: 'Añadir al calendario' })).toHaveCount(0);
    await expect(
      page.getByRole('group', { name: 'Suscribirse al calendario de conciertos' }),
    ).toHaveCount(0);
    for (const [href, uid] of [
      ['/conciertos/fun-club-2026-12-04.ics', 'fun-club-2026-12-04'],
      ['/conciertos.ics', 'malandar-2026-05-01'],
    ] as const) {
      const response = await request.get(href);
      expect(response.status()).toBe(200);
      expect(response.headers()['content-type']).toContain('text/calendar');
      const body = await response.text();
      expect(body).toContain('BEGIN:VCALENDAR');
      expect(body).toContain(uid);
    }

    await page.goto('/conciertos/');
    await expect(page.getByRole('group', { name: 'Añadir al calendario' })).toHaveCount(0);
    const feed = page.getByRole('group', { name: 'Suscribirse al calendario de conciertos' });
    await expect(feed.getByRole('link', { name: 'Google Calendar' })).toHaveAttribute(
      'href',
      'https://calendar.google.com/calendar/render?cid=webcal%3A%2F%2Fwhatthea49.vercel.app%2Fconciertos.ics',
    );
    await expect(feed.getByRole('link', { name: 'Apple, Outlook y otros' })).toHaveAttribute(
      'href',
      'webcal://whatthea49.vercel.app/conciertos.ics',
    );
  });

  test('el cartel del listado lleva a la ficha, el visor solo en la ficha, y "Ver correo"', async ({
    page,
  }) => {
    await page.goto('/conciertos/');
    const lightbox = page.locator('#poster-view');
    await page.locator('.gig .poster').first().click();
    await expect(page).toHaveURL(/\/conciertos\/fun-club-2026-12-04\/$/);
    await expect(lightbox).not.toHaveAttribute('open', '');
    await page.locator('a[data-lightbox]').first().click();
    await expect(lightbox).toHaveAttribute('open', '');
    await lightbox.locator('[data-close]').click();
    await expect(lightbox).not.toHaveAttribute('open', '');

    await page.goto('/contacto/');
    await page.locator('#mail').click();
    const mailLink = page.locator('a#mail');
    await expect(mailLink).toHaveAttribute('href', /^mailto:[^@]+@[^@]+\.[^@]+$/);
    await expect(mailLink).toBeFocused();
  });

  test('menú con JS: lista las páginas y marca la actual', async ({ page }) => {
    await page.goto('/prensa/');
    if ((page.viewportSize()?.height ?? 0) > 2000) return; // sin la clase .js no hay menú
    const toggle = page.locator('#menu-toggle');
    const menu = page.locator('#menu');
    await expect(page.locator('#menu-fallback')).toHaveCount(0);
    await toggle.click();
    await expect(menu).toHaveAttribute('open', '');
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await expect(menu.locator('nav a')).toHaveText(NAV);
    await expect(menu.locator('a[aria-current="page"]')).toHaveText('Prensa');
    await page.keyboard.press('Escape');
    await expect(menu).not.toHaveAttribute('open', '');
    await expect(toggle).toBeFocused();
  });

  test('página 404 accesible y con vuelta al inicio', async ({ page }) => {
    const response = await page.goto('/pagina-inexistente');
    expect(response?.status()).toBe(404);
    await expect(page.locator('h1')).toHaveText('404');
    await expect(page.getByText('Página no encontrada')).toBeVisible();
    await expect(page.locator('main a[href="/"]')).toHaveText('Volver al inicio');
  });

  test('favicon.ico responde 200 y /img + /og llevan Cache-Control público', async ({
    request,
  }) => {
    const favicon = await request.get('/favicon.ico');
    expect(favicon.status()).toBe(200);
    expect(favicon.headers()['content-type']).toContain('image/x-icon');

    for (const assetPath of ['/og/web.jpg', '/img/logo-1080.webp']) {
      const res = await request.get(assetPath);
      expect(res.status()).toBe(200);
      expect(res.headers()['cache-control']).toContain('max-age=604800');
    }
  });

  test('modo blanco: invierte a fondo blanco sin cookies, persiste y pasa axe WCAG AA', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');

    const toggle = page.locator('#theme-toggle');
    await expect(toggle).toBeVisible();
    await expect(toggle).toHaveAttribute('aria-pressed', 'false');
    await toggle.click();

    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    await expect(toggle).toHaveAttribute('aria-pressed', 'true');
    const colors = await page.evaluate(() => ({
      bg: getComputedStyle(document.body).backgroundColor,
      fg: getComputedStyle(document.body).color,
    }));
    expect(colors).toEqual({ bg: 'rgb(255, 255, 255)', fg: 'rgb(0, 0, 0)' });
    expect(await page.context().cookies()).toEqual([]);

    for (const route of ['/', '/banda/', '/conciertos/', '/prensa/', '/contacto/']) {
      await page.goto(route);
      await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
      const { violations } = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
        .analyze();
      expect(
        violations.map(({ id, nodes }) => ({ id, nodes: nodes.length })),
        route,
      ).toEqual([]);
    }

    await page.locator('#theme-toggle').click();
    await expect(page.locator('html')).not.toHaveAttribute('data-theme', 'light');
    const darkBg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    expect(darkBg).toBe('rgb(0, 0, 0)');
  });
});

test.describe('WP13 · Navegación sin JS (ADR-0004 §3)', () => {
  test.use({ javaScriptEnabled: false });

  test('desde la portada se llega a todas las páginas solo con enlaces', async ({ page }) => {
    const pending: string[] = ['/'];
    const seen = new Set<string>(pending);
    while (pending.length > 0) {
      const path = pending.shift() as string;
      await page.goto(path);
      await expect(page.locator('#menu-toggle')).toBeHidden();
      const hrefs = await page
        .locator('a[href^="/"]')
        .evaluateAll((links) => links.map((a) => a.getAttribute('href') ?? ''));
      for (const href of hrefs) {
        if (!href.endsWith('/') || seen.has(href)) continue;
        seen.add(href);
        pending.push(href);
      }
    }
    expect([...seen].sort()).toEqual([...PAGES].sort());
  });

  test('el botón del menú lleva a la navegación del pie', async ({ page }) => {
    await page.goto('/conciertos/');
    const fallback = page.locator('#menu-fallback');
    await expect(fallback).toBeVisible();
    await expect(fallback).toHaveAttribute('href', '#paginas');
    await expect(fallback).toHaveAccessibleName('Menú');
    await fallback.click();
    await expect(page).toHaveURL(/#paginas$/);
    await expect(page.locator('#paginas')).toBeInViewport();
    await expect(page.locator('#paginas a')).toHaveText(NAV);
  });
});
