import { readFileSync } from 'node:fs';
// Misma conversión que hace Vercel con los `redirects` de `vercel.json`.
import { convertRedirects } from '@vercel/routing-utils/dist/superstatic.js';
import { describe, expect, it } from 'vitest';

interface Redirect {
  source: string;
  destination: string;
  permanent?: boolean;
}

const config = JSON.parse(readFileSync('vercel.json', 'utf8')) as { redirects?: Redirect[] };
interface RedirectRoute {
  src: string;
  headers: { Location: string };
  status: number;
}

const routes = convertRedirects(config.redirects ?? []) as RedirectRoute[];

/** Destino al que Vercel redirigiría `path`, o `undefined` si no redirige. */
function redirectOf(path: string): string | undefined {
  for (const route of routes) {
    const match = new RegExp(route.src).exec(path);
    if (match) {
      return route.headers.Location.replace(
        /\$(\d+)/g,
        (_: string, n: string) => match[Number(n)] ?? '',
      );
    }
  }
  return undefined;
}

describe('vercel.json: páginas sin barra final', () => {
  it('redirige las páginas públicas a su URL canónica con barra (308)', () => {
    expect(routes.every((route) => route.status === 308)).toBe(true);
    expect(redirectOf('/banda')).toBe('/banda/');
    expect(redirectOf('/conciertos')).toBe('/conciertos/');
    expect(redirectOf('/conciertos/fun-club-2026')).toBe('/conciertos/fun-club-2026/');
    expect(redirectOf('/en/band')).toBe('/en/band/');
  });

  it('no toca la portada, las URL con barra ni los archivos', () => {
    for (const path of [
      '/',
      '/banda/',
      '/conciertos.ics',
      '/conciertos/fun-club-2026.ics',
      '/noticias/rss.xml',
      '/sitemap.xml',
      '/favicon.ico',
      '/epk/kit.zip',
    ]) {
      expect(redirectOf(path), path).toBeUndefined();
    }
  });

  it('no toca la API, el panel, los recursos ni los enlaces del boletín', () => {
    for (const path of [
      '/api',
      '/api/admin/media',
      '/admin',
      '/admin/login',
      '/admin/conciertos/123',
      '/_astro/x',
      '/og/conciertos/x',
      '/img/x',
      '/fonts/x',
      '/media/docs/x',
      '/newsletter/confirmar',
    ]) {
      expect(redirectOf(path), path).toBeUndefined();
    }
  });
});
