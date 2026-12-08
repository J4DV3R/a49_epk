import { site } from '@core/config/site';

/** URL completa a partir de una ruta de la web o de una URL ya completa. La base sale de `site.ts`. */
export function absoluteUrl(pathOrUrl: string, base: string = site.url): string {
  return new URL(pathOrUrl, base).href;
}
