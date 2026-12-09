import { describe, expect, it } from 'vitest';
import astroConfig from '../../../astro.config';
import { DEFAULT_LOCALE, LOCALES } from './locales';
import {
  fillPattern,
  HOME_ROUTE,
  langParam,
  localeFromPath,
  localePrefix,
  localeStaticPaths,
  routeAlternates,
  routeLocales,
  routePath,
  routeSegments,
  switchLocalePath,
  toUrlPath,
  type PageRoute,
} from './routes';

// `content: []`: declaran expresamente que no dependen de contenido (si no, solo en español).
const concerts: PageRoute = {
  name: 'concerts',
  path: { es: 'conciertos', en: 'gigs' },
  content: [],
};
const concertsEsOnly: PageRoute = { name: 'concerts', path: { es: 'conciertos' } };
const detail: PageRoute = {
  name: 'concerts.detail',
  path: { es: 'conciertos/[slug]', en: 'gigs/[slug]' },
  content: [],
};

describe('prefijos de idioma', () => {
  it('español en la raíz e inglés bajo /en', () => {
    expect(localePrefix('es')).toBe('');
    expect(localePrefix('en')).toBe('/en');
    expect(toUrlPath('es', '')).toBe('/');
    expect(toUrlPath('en', '')).toBe('/en/');
    expect(toUrlPath('es', 'conciertos')).toBe('/conciertos/');
    expect(toUrlPath('en', 'gigs/fun-club')).toBe('/en/gigs/fun-club/');
  });

  it('localeFromPath lee el idioma del prefijo', () => {
    expect(localeFromPath('/')).toBe('es');
    expect(localeFromPath('/conciertos/')).toBe('es');
    expect(localeFromPath('/en/')).toBe('en');
    expect(localeFromPath('/en/gigs/x/')).toBe('en');
    expect(localeFromPath('/es/')).toBe('es');
    expect(localeFromPath('/enlaces/')).toBe('es');
  });

  it('langParam da el parámetro de [...lang]', () => {
    expect(langParam('es')).toBeUndefined();
    expect(langParam('en')).toBe('en');
  });

  it('coincide con la configuración i18n de Astro', () => {
    expect(astroConfig.i18n?.locales).toEqual([...LOCALES]);
    expect(astroConfig.i18n?.defaultLocale).toBe(DEFAULT_LOCALE);
    const routing = astroConfig.i18n?.routing;
    expect(typeof routing === 'object' && routing.prefixDefaultLocale).toBe(false);
  });
});

describe('forma de las rutas', () => {
  it('acepta slugs y parámetros, sin barras sobrantes', () => {
    expect(routeSegments('')).toEqual([]);
    expect(routeSegments('conciertos/[slug]')).toEqual(['conciertos', '[slug]']);
    for (const bad of ['/conciertos', 'conciertos/', 'Conciertos', 'galería', 'a//b', '[1x]']) {
      expect(() => routeSegments(bad), bad).toThrow(/Ruta no válida/);
    }
  });

  it('fillPattern rellena parámetros comunes o por idioma', () => {
    expect(fillPattern('conciertos/[slug]', 'es', { slug: 'fun-club-2026-12-04' })).toBe(
      'conciertos/fun-club-2026-12-04',
    );
    expect(
      fillPattern('gigs/[slug]', 'en', { slug: { es: 'primer-paso', en: 'first-step' } }),
    ).toBe('gigs/first-step');
    expect(fillPattern('gigs/[slug]', 'en', { slug: { es: 'primer-paso' } })).toBeUndefined();
    expect(fillPattern('gigs/[slug]', 'en')).toBeUndefined();
    expect(() => fillPattern('conciertos/[slug]', 'es', { slug: 'Fun Club' })).toThrow(
      /Parámetro "slug" no válido/,
    );
  });
});

describe('páginas por idioma: sin inglés no hay página en inglés', () => {
  it('deniega por defecto: sin `content` declarado, solo existe en español', () => {
    const undeclared: PageRoute = { name: 'concerts', path: { es: 'conciertos', en: 'gigs' } };
    expect(routeLocales(undeclared)).toEqual(['es']);
    expect(routePath(undeclared, 'en')).toBeUndefined();
    expect(routeAlternates(undeclared)).toEqual({ es: '/conciertos/' });
    expect(routeLocales({ ...undeclared, content: [] })).toEqual(['es', 'en']);
  });

  it('una ruta con slug en los dos idiomas existe en los dos', () => {
    expect(routePath(concerts, 'es')).toBe('/conciertos/');
    expect(routePath(concerts, 'en')).toBe('/en/gigs/');
    expect(routeLocales(concerts)).toEqual(['es', 'en']);
  });

  it('sin slug en inglés no existe en inglés', () => {
    expect(routePath(concertsEsOnly, 'en')).toBeUndefined();
    expect(routeLocales(concertsEsOnly)).toEqual(['es']);
  });

  it('sin contenido en inglés no existe en inglés, aunque tenga slug', () => {
    const route: PageRoute = { ...concerts, content: [{ es: 'Conciertos' }] };
    expect(routeLocales(route)).toEqual(['es']);
    expect(routeLocales({ ...concerts, content: [{ es: 'Conciertos', en: 'Gigs' }] })).toEqual([
      'es',
      'en',
    ]);
  });

  it('un contenido que falta o está en blanco anula la página también en español', () => {
    expect(routeLocales({ ...concerts, content: [undefined] })).toEqual([]);
    expect(routeLocales({ ...concerts, content: [{ es: '  ' }] })).toEqual([]);
  });

  it('las fichas dependen también del parámetro en cada idioma', () => {
    expect(routeLocales(detail, { slug: { es: 'malandar-2026-05-01' } })).toEqual(['es']);
    expect(routeAlternates(detail, { slug: 'malandar-2026-05-01' })).toEqual({
      es: '/conciertos/malandar-2026-05-01/',
      en: '/en/gigs/malandar-2026-05-01/',
    });
  });

  it('las alternates solo incluyen los idiomas que existen (hreflang)', () => {
    expect(routeAlternates(concertsEsOnly)).toEqual({ es: '/conciertos/' });
  });
});

describe('portada', () => {
  it('existe en español; en inglés solo cuando la banda escriba título y descripción', () => {
    expect(routePath(HOME_ROUTE, 'es')).toBe('/');
    expect(routePath(HOME_ROUTE, 'en')).toBeUndefined();
    expect(localeStaticPaths(HOME_ROUTE)).toEqual([
      { params: { lang: undefined }, props: { locale: 'es' } },
    ]);
  });

  it('con título y descripción en inglés, también en /en/', () => {
    const home: PageRoute = {
      ...HOME_ROUTE,
      content: [
        { es: 'A', en: 'A' },
        { es: 'B', en: 'B' },
      ],
    };
    expect(localeStaticPaths(home)).toEqual([
      { params: { lang: undefined }, props: { locale: 'es' } },
      { params: { lang: 'en' }, props: { locale: 'en' } },
    ]);
  });
});

describe('cambio de idioma (CU-08)', () => {
  const homeBoth: PageRoute = { name: 'home', path: { es: '', en: '' }, content: [] };

  it('lleva a la misma página si está traducida', () => {
    expect(switchLocalePath(concerts, 'en', undefined, homeBoth)).toBe('/en/gigs/');
    expect(switchLocalePath(concerts, 'es', undefined, homeBoth)).toBe('/conciertos/');
  });

  it('lleva a la portada del otro idioma si la página no está traducida', () => {
    expect(switchLocalePath(concertsEsOnly, 'en', undefined, homeBoth)).toBe('/en/');
  });

  it('sin ninguna página en ese idioma no hay destino (no se muestra el selector)', () => {
    expect(switchLocalePath(concertsEsOnly, 'en')).toBeUndefined();
  });
});
