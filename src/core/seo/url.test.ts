import { describe, expect, it } from 'vitest';
import { absoluteUrl, isHttpsUrl, isInternalPath, pagePath, pageUrl, resourceUrl } from './url';

const NOT_INTERNAL = [
  '//otro.example',
  '//otro.example/conciertos/',
  '/\\otro.example',
  '\\\\otro.example',
  'https://otro.example/',
  'http://whatthea49.vercel.app/',
  'javascript:alert(1)',
  'data:text/html,x',
  'conciertos/',
  './conciertos/',
  '../conciertos/',
  '',
  ' /conciertos/',
  '/con ciertos/',
  '/conciertos/\n',
];

describe('isInternalPath()', () => {
  it('acepta rutas que empiezan por una sola barra', () => {
    for (const path of ['/', '/conciertos/', '/en/gigs/x/', '/img/logo.jpg', '/sitemap.xml']) {
      expect(isInternalPath(path), path).toBe(true);
    }
  });

  it('rechaza protocol-relative, esquemas, relativas, barras invertidas y espacios', () => {
    for (const path of NOT_INTERNAL) expect(isInternalPath(path), path).toBe(false);
  });
});

describe('absoluteUrl()', () => {
  it('compone la URL con site.url', () => {
    expect(absoluteUrl('/')).toBe('https://whatthea49.vercel.app/');
    expect(absoluteUrl('/img/logo.jpg', 'https://ejemplo.test/')).toBe(
      'https://ejemplo.test/img/logo.jpg',
    );
  });

  it('falla con todo lo que no es una ruta interna (no se sale de la web)', () => {
    for (const path of NOT_INTERNAL) {
      expect(() => absoluteUrl(path), path).toThrow(/no es una ruta interna/);
    }
  });
});

describe('pagePath() y pageUrl()', () => {
  it('pone la barra final de routes.ts a las páginas', () => {
    expect(pagePath('/')).toBe('/');
    expect(pagePath('/conciertos')).toBe('/conciertos/');
    expect(pagePath('/conciertos/')).toBe('/conciertos/');
    expect(pagePath('/en')).toBe('/en/');
    expect(pageUrl('/en/gigs/fun-club')).toBe('https://whatthea49.vercel.app/en/gigs/fun-club/');
  });

  it('deja los archivos como están', () => {
    expect(pagePath('/sitemap-es.xml')).toBe('/sitemap-es.xml');
    expect(pagePath('/feeds/conciertos.ics')).toBe('/feeds/conciertos.ics');
  });

  it('una página no lleva consulta ni ancla, ni sale de la web', () => {
    expect(() => pagePath('/conciertos/?a=1')).toThrow(/"\?" ni "#"/);
    expect(() => pagePath('/#banda')).toThrow(/"\?" ni "#"/);
    expect(() => pageUrl('//otro.example')).toThrow(/no es una ruta interna/);
  });
});

describe('resourceUrl()', () => {
  it('admite rutas internas y URL https externas (entradas, prensa, redes)', () => {
    expect(resourceUrl('/img/cartel-funclub-1000.webp')).toBe(
      'https://whatthea49.vercel.app/img/cartel-funclub-1000.webp',
    );
    expect(resourceUrl('https://bolosur.substack.com/p/a-49-la-union-ante-el-caos')).toBe(
      'https://bolosur.substack.com/p/a-49-la-union-ante-el-caos',
    );
    expect(isHttpsUrl('https://www.tiktok.com/@what.the.a49')).toBe(true);
  });

  it('rechaza protocol-relative, http, javascript y URL rotas', () => {
    for (const value of [
      '//otro.example/x.jpg',
      'http://otro.example/',
      'javascript:x',
      'https://',
    ]) {
      expect(isHttpsUrl(value), value).toBe(false);
      expect(() => resourceUrl(value), value).toThrow();
    }
  });
});
