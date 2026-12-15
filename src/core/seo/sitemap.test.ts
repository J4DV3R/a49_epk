import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { z } from 'astro/zod';
import { site } from '@core/config/site';
import type { Locale } from '@core/i18n/locales';
import { HOME_ROUTE, type PageRoute } from '@core/i18n/routes';
import { ModuleRegistry, type ModuleDefinition, type SitemapEntry } from '@core/modules';
import type { Repository } from '@core/repo/Repository';
import { registry as webRegistry } from '@modules/index';
import {
  CORE_PAGES,
  renderRobots,
  renderSitemapIndex,
  renderUrlset,
  sitemapEntries,
  sitemapLocales,
  sitemapPath,
} from './sitemap';

type Item = { id: string };

const emptyRepository: Repository<Item> = {
  list: async () => [],
  get: async () => null,
  create: async (data) => data,
  update: async (id) => ({ id }),
  delete: async () => undefined,
};

function fakeModule(
  key: string,
  pages: Partial<Record<Locale, readonly SitemapEntry[]>>,
  visible: (locale: Locale) => boolean = (l) => (pages[l]?.length ?? 0) > 0,
): ModuleDefinition<Item> {
  return {
    key,
    audience: 'public',
    order: 1,
    schema: z.object({ id: z.string() }),
    repository: emptyRepository,
    isVisible: async ({ locale }) => visible(locale),
    sitemap: async ({ locale }) => pages[locale] ?? [],
  };
}

const paths = (entries: readonly SitemapEntry[]) => entries.map((e) => e.path);
const empty = new ModuleRegistry();

describe('sitemapEntries', () => {
  it('hoy solo existe la portada en español: el inglés no tiene páginas', async () => {
    expect(CORE_PAGES).toEqual([HOME_ROUTE]);
    expect(paths(await sitemapEntries(empty, 'es'))).toEqual(['/']);
    expect(await sitemapEntries(empty, 'en')).toEqual([]);
  });

  it('el registro real de la web lista la portada y las páginas de los módulos (WP13)', async () => {
    expect(paths(await sitemapEntries(webRegistry, 'es'))).toEqual([
      '/',
      '/banda/',
      '/conciertos/',
      '/conciertos/fun-club-2026-12-04/',
      '/conciertos/malandar-2026-05-01/',
      '/prensa/',
      '/epk/',
      '/contacto/',
    ]);
    // Sin textos en inglés no hay páginas en inglés.
    expect(await sitemapEntries(webRegistry, 'en')).toEqual([]);
    expect(await sitemapLocales(webRegistry)).toEqual(['es']);
  });

  it('añade las páginas de los módulos visibles, después de las del núcleo', async () => {
    const registry = new ModuleRegistry([
      fakeModule('concerts', {
        es: [{ path: '/conciertos/' }, { path: '/conciertos/malandar-2026-05-01/' }],
        en: [{ path: '/en/concerts/' }],
      }),
    ]);
    expect(paths(await sitemapEntries(registry, 'es'))).toEqual([
      '/',
      '/conciertos/',
      '/conciertos/malandar-2026-05-01/',
    ]);
    expect(paths(await sitemapEntries(registry, 'en'))).toEqual(['/en/concerts/']);
  });

  it('no incluye los módulos que no son visibles (sin contenido o desactivados)', async () => {
    const hidden = fakeModule('news', { es: [{ path: '/noticias/' }] }, () => false);
    expect(paths(await sitemapEntries(new ModuleRegistry([hidden]), 'es'))).toEqual(['/']);

    const disabled = new ModuleRegistry([fakeModule('news', { es: [{ path: '/noticias/' }] })], {
      settings: { load: async () => ({ news: { enabled: false } }) },
    });
    expect(paths(await sitemapEntries(disabled, 'es'))).toEqual(['/']);
  });

  it('una ruta de otro idioma o sin barra inicial es un error del módulo', async () => {
    const wrongLocale = new ModuleRegistry([fakeModule('press', { en: [{ path: '/prensa/' }] })]);
    await expect(sitemapEntries(wrongLocale, 'en')).rejects.toThrow(
      /"press" da una ruta de sitemap ajena a "en": \/prensa\//,
    );

    const englishInSpanish = new ModuleRegistry([
      fakeModule('press', { es: [{ path: '/en/press/' }] }),
    ]);
    await expect(sitemapEntries(englishInSpanish, 'es')).rejects.toThrow(/ajena a "es"/);

    const relative = new ModuleRegistry([fakeModule('press', { es: [{ path: 'prensa/' }] })]);
    await expect(sitemapEntries(relative, 'es')).rejects.toThrow(/ajena a "es": prensa\//);

    for (const path of ['//otro.example/', '//otro.example/en/', '/\\otro.example', 'https://x/']) {
      const outside = new ModuleRegistry([fakeModule('press', { es: [{ path }], en: [{ path }] })]);
      await expect(sitemapEntries(outside, 'es'), path).rejects.toThrow(/ajena/);
      await expect(sitemapEntries(outside, 'en'), path).rejects.toThrow(/ajena/);
    }
  });

  it('pone la barra final de routes.ts y quita las repetidas por ella', async () => {
    const registry = new ModuleRegistry([
      fakeModule('concerts', { es: [{ path: '/conciertos' }, { path: '/conciertos/' }] }),
    ]);
    expect(paths(await sitemapEntries(registry, 'es'))).toEqual(['/', '/conciertos/']);
  });

  it('quita las rutas repetidas y se queda con la primera', async () => {
    const lastmod = new Date('2026-05-02T10:00:00Z');
    const registry = new ModuleRegistry([
      fakeModule('concerts', { es: [{ path: '/' }, { path: '/conciertos/', lastmod }] }),
      fakeModule('press', { es: [{ path: '/conciertos/' }] }),
    ]);
    expect(await sitemapEntries(registry, 'es')).toEqual([
      { path: '/' },
      { path: '/conciertos/', lastmod },
    ]);
  });

  it('las páginas del núcleo solo entran en los idiomas en que existen', async () => {
    const both: PageRoute = {
      name: 'press-kit',
      path: { es: 'dossier', en: 'press-kit' },
      content: [],
    };
    const undeclared: PageRoute = { name: 'epk', path: { es: 'epk', en: 'epk' } };
    const onlySpanish: PageRoute = {
      name: 'contacto',
      path: { es: 'contacto', en: 'contact' },
      content: [{ es: 'Contacto' }],
    };
    expect(paths(await sitemapEntries(empty, 'es', [both, onlySpanish, undeclared]))).toEqual([
      '/dossier/',
      '/contacto/',
      '/epk/',
    ]);
    expect(paths(await sitemapEntries(empty, 'en', [both, onlySpanish, undeclared]))).toEqual([
      '/en/press-kit/',
    ]);
  });
});

describe('sitemapLocales', () => {
  it('solo los idiomas con al menos una página', async () => {
    expect(await sitemapLocales(empty)).toEqual(['es']);
    const withEnglish = new ModuleRegistry([
      fakeModule('concerts', { en: [{ path: '/en/concerts/' }] }),
    ]);
    expect(await sitemapLocales(withEnglish)).toEqual(['es', 'en']);
    expect(await sitemapLocales(empty, [])).toEqual([]);
  });
});

describe('renderUrlset', () => {
  it('da el mismo XML que el sitemap de la web actual, sin la fecha fija', () => {
    expect(renderUrlset([{ path: '/' }])).toBe(
      [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
        '  <url>',
        `    <loc>${site.url}</loc>`,
        '  </url>',
        '</urlset>',
        '',
      ].join('\n'),
    );
  });

  it('pone lastmod como fecha de Madrid', () => {
    // 23:30 UTC del 30 de abril ya es 1 de mayo en Madrid (UTC+2).
    const xml = renderUrlset([{ path: '/conciertos/', lastmod: new Date('2026-04-30T23:30:00Z') }]);
    expect(xml).toContain(
      '  <url>\n    <loc>https://whatthea49.vercel.app/conciertos/</loc>\n    <lastmod>2026-05-01</lastmod>\n  </url>\n',
    );
  });

  it('escapa los caracteres especiales de XML y usa la URL de la configuración', () => {
    const xml = renderUrlset([{ path: '/a?b=1&c=<2>' }], { ...site, url: 'https://ejemplo.test/' });
    expect(xml).toContain('<loc>https://ejemplo.test/a?b=1&amp;c=%3C2%3E</loc>');
    expect(xml).not.toContain('whatthea49');
  });

  it('un sitemap sin páginas es un urlset vacío válido', () => {
    expect(renderUrlset([])).toBe(
      '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n</urlset>\n',
    );
  });
});

describe('renderSitemapIndex', () => {
  it('enlaza un sitemap por idioma con páginas', () => {
    expect(sitemapPath('es')).toBe('/sitemap-es.xml');
    expect(sitemapPath('en')).toBe('/sitemap-en.xml');
    expect(renderSitemapIndex(['es'])).toBe(
      [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
        '  <sitemap>',
        '    <loc>https://whatthea49.vercel.app/sitemap-es.xml</loc>',
        '  </sitemap>',
        '</sitemapindex>',
        '',
      ].join('\n'),
    );
    const both = renderSitemapIndex(['es', 'en']);
    expect(both.match(/<sitemap>/g)).toHaveLength(2);
    expect(both).toContain('<loc>https://whatthea49.vercel.app/sitemap-en.xml</loc>');
  });
});

describe('renderRobots', () => {
  it('es idéntico al robots.txt de la web actual', () => {
    const main = 'User-agent: *\nAllow: /\n\nSitemap: https://whatthea49.vercel.app/sitemap.xml\n';
    expect(renderRobots()).toBe(main);
  });

  it('toma la URL del sitemap de la configuración del sitio', () => {
    expect(renderRobots({ ...site, url: 'https://ejemplo.test/' })).toContain(
      'Sitemap: https://ejemplo.test/sitemap.xml',
    );
  });

  it('public/ ya no tiene robots.txt ni sitemap.xml que tapen a los generados', () => {
    for (const file of ['robots.txt', 'sitemap.xml']) {
      expect(() => readFileSync(new URL(`../../../public/${file}`, import.meta.url))).toThrow();
    }
  });
});
