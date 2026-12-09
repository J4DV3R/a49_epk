import { describe, expect, it } from 'vitest';
import { z } from 'astro/zod';
import type { Locale } from '@core/i18n/locales';
import { HOME_ROUTE, routePath, type PageRoute } from '@core/i18n/routes';
import { ModuleRegistry, type ModuleDefinition, type ModulePage } from '@core/modules';
import type { Repository } from '@core/repo/Repository';
import { registry as webRegistry } from '@modules/index';
import { homeSections, modulePages, oneLine, pageTitle, pathParam, siteNav } from './pages';

type Item = { id: string };

const emptyRepository: Repository<Item> = {
  list: async () => [],
  get: async () => null,
  create: async (data) => data,
  update: async (id) => ({ id }),
  delete: async () => undefined,
};

const view = async () => ({ default: () => null });
const LIST: PageRoute = { name: 'list', path: { es: 'conciertos' } };
const DETAIL: PageRoute = { name: 'detail', path: { es: 'conciertos/[slug]', en: 'gigs/[slug]' } };

function fakeModule(
  key: string,
  order: number,
  pages: readonly ModulePage[],
  visible = true,
): ModuleDefinition<Item> {
  return {
    key,
    audience: 'public',
    order,
    schema: z.object({ id: z.string() }),
    repository: emptyRepository,
    isVisible: async () => visible,
    pages: async () => pages,
  };
}

describe('modulePages', () => {
  it('da las páginas de los módulos visibles con su ruta completa, en el orden del registro', async () => {
    const registry = new ModuleRegistry([
      fakeModule('b', 2, [{ route: DETAIL, params: { slug: 'malandar-2026-05-01' }, load: view }]),
      fakeModule('a', 1, [{ route: LIST, nav: 'ui.nav.concerts', load: view }]),
      fakeModule('hidden', 3, [{ route: LIST, load: view }], false),
    ]);
    const pages = await modulePages(registry, 'es');
    expect(pages.map((p) => [p.module, p.path])).toEqual([
      ['a', '/conciertos/'],
      ['b', '/conciertos/malandar-2026-05-01/'],
    ]);
  });

  it('descarta las páginas que no existen en el idioma (sin contenido en inglés)', async () => {
    const registry = new ModuleRegistry([
      fakeModule('a', 1, [
        { route: LIST, load: view },
        { route: DETAIL, params: { slug: 'x' }, load: view },
      ]),
    ]);
    expect(await modulePages(registry, 'en' as Locale)).toEqual([]);
  });

  it('falla si dos páginas dan la misma ruta', async () => {
    const registry = new ModuleRegistry([
      fakeModule('a', 1, [{ route: LIST, load: view }]),
      fakeModule('b', 2, [{ route: LIST, load: view }]),
    ]);
    await expect(modulePages(registry, 'es')).rejects.toThrow(/Ruta repetida/);
  });
});

describe('siteNav', () => {
  it('lista Inicio y las páginas principales de la web real, sin las fichas', async () => {
    expect(await siteNav(webRegistry, 'es')).toEqual([
      { href: '/', label: 'Inicio' },
      { href: '/banda/', label: 'La banda' },
      { href: '/conciertos/', label: 'Conciertos' },
      { href: '/prensa/', label: 'Prensa' },
      { href: '/epk/', label: 'EPK' },
      { href: '/contacto/', label: 'Contacto' },
    ]);
  });

  it('sin páginas en inglés, la navegación en inglés queda vacía', async () => {
    expect(await siteNav(webRegistry, 'en')).toEqual([]);
  });

  it('WP10: cada página tiene slug en inglés, pero sin textos en inglés no hay ninguna /en/', async () => {
    const spanish = await modulePages(webRegistry, 'es');
    expect(spanish.length).toBeGreaterThan(0);
    for (const { page } of spanish) expect(page.route.path.en, page.route.name).toBeDefined();
    expect(await modulePages(webRegistry, 'en')).toEqual([]);
    // Ni portada: el título y la descripción de la web no están escritos en inglés.
    expect(routePath(HOME_ROUTE, 'en')).toBeUndefined();
  });
});

describe('homeSections', () => {
  it('da los bloques de portada de los módulos visibles por su order', async () => {
    const withHome = (key: string, order: number, homeOrder: number, visible = true) => ({
      ...fakeModule(key, order, [], visible),
      homeSection: { order: homeOrder, load: view },
    });
    const registry = new ModuleRegistry([
      withHome('a', 1, 30),
      withHome('b', 2, 10),
      fakeModule('sin-bloque', 3, []),
      withHome('oculto', 4, 5, false),
    ]);
    expect((await homeSections(registry, 'es')).map((s) => s.module)).toEqual(['b', 'a']);
  });

  it('en la web real: banda, concierto destacado y prensa (sin noticias no hay bloque)', async () => {
    expect((await homeSections(webRegistry, 'es')).map((s) => s.module)).toEqual([
      'members',
      'concerts',
      'press',
    ]);
  });
});

describe('pathParam, oneLine y pageTitle', () => {
  it('quita el prefijo del idioma y las barras', () => {
    expect(pathParam('/conciertos/malandar-2026-05-01/', 'es')).toBe(
      'conciertos/malandar-2026-05-01',
    );
    expect(pathParam('/en/gigs/x/', 'en')).toBe('gigs/x');
  });

  it('pone los títulos con saltos de línea en una sola línea', () => {
    expect(oneLine('Contacto y\ncontratación')).toBe('Contacto y contratación');
    expect(pageTitle('Seis formas de\n entender la música', 'A-49')).toBe(
      'Seis formas de entender la música · A-49',
    );
  });
});
