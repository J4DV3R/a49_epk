import { site } from '@core/config/site';

/**
 * URL de la web. La base sale de `site.ts`. Solo se aceptan rutas internas (`/conciertos/`,
 * `/img/x.webp`): nada de `//otro.example` (protocol-relative), `https:…`, `javascript:…`,
 * rutas relativas ni barras invertidas, que harían que el canonical, el sitemap o el JSON-LD
 * apuntaran fuera de la web.
 */

const INTERNAL_PATH = /^\/(?![/\\])[^\s\\]*$/;

/** ¿Es una ruta interna de la web? Empieza por una sola `/` y no lleva espacios ni `\`. */
export function isInternalPath(path: string): boolean {
  // eslint-disable-next-line no-control-regex
  return INTERNAL_PATH.test(path) && !/[\u0000-\u001f\u007f]/.test(path);
}

function assertInternalPath(path: string, where: string): void {
  if (!isInternalPath(path)) {
    throw new Error(
      `${where}: "${path}" no es una ruta interna de la web (debe empezar por una "/")`,
    );
  }
}

/**
 * Ruta de una página con la barra final de `routes.ts`: `/conciertos` → `/conciertos/`.
 * Los archivos (último segmento con extensión, `/sitemap.xml`) se dejan como están. Una página no
 * lleva `?` ni `#`.
 */
export function pagePath(path: string, where = 'Ruta de página'): string {
  assertInternalPath(path, where);
  if (/[?#]/.test(path)) throw new Error(`${where}: "${path}" no puede llevar "?" ni "#"`);
  const last = path.slice(path.lastIndexOf('/') + 1);
  return last === '' || last.includes('.') ? path : `${path}/`;
}

/** URL completa de una ruta interna. Falla con cualquier otra cosa. */
export function absoluteUrl(path: string, base: string = site.url): string {
  assertInternalPath(path, 'URL');
  const url = new URL(path, base);
  if (url.origin !== new URL(base).origin) throw new Error(`URL fuera de la web: ${path}`);
  return url.href;
}

/** URL completa de una página (ruta interna con su barra final normalizada). */
export function pageUrl(path: string, base: string = site.url): string {
  return absoluteUrl(pagePath(path), base);
}

/** ¿Es una URL externa válida para publicar? Solo `https:` con servidor. */
export function isHttpsUrl(value: string): boolean {
  if (!/^https:\/\/[^/\\]/i.test(value)) return false;
  try {
    return new URL(value).protocol === 'https:';
  } catch {
    return false;
  }
}

/**
 * URL de un recurso que puede estar en la web (imagen, cartel) o fuera (entradas): una ruta interna
 * o una URL `https:` completa. Falla con lo demás (`//otro.example`, `http:`, `javascript:`…).
 */
export function resourceUrl(pathOrUrl: string, base: string = site.url): string {
  if (isHttpsUrl(pathOrUrl)) return new URL(pathOrUrl).href;
  return absoluteUrl(pathOrUrl, base);
}
