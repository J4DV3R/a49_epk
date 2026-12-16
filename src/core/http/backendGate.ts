import type { MiddlewareHandler } from 'astro';
import { SAFE_METHODS } from './methods';
import { API_HEADERS, withApiHeaders } from './responses';

/**
 * Protecciones del servidor que se aplican en `src/middleware.ts`:
 * - Interruptor del backend (ADR-0002 §1.4): mientras `BACKEND_ENABLED` no sea `true`, `/api/*`
 *   y `/admin/*` responden 404 como si no existieran. Así el Hito 1 publica solo la parte
 *   estática aunque el código del backend esté integrado. Única excepción: el cron diario
 *   (`ALWAYS_ON_PATHS`), que con el backend apagado solo relanza la publicación para que los
 *   conciertos pasen a "anteriores" (Hito 2); exige igualmente `CRON_SECRET`.
 * - `no-store` en toda respuesta de `/api` y `/admin` (también 403, 404 y redirecciones).
 * - Comprobación de origen de las peticiones que modifican datos (sustituye a
 *   `security.checkOrigin` de Astro, que responde antes del middleware y sin `no-store`).
 */
export const BACKEND_PREFIXES = ['/api', '/admin'] as const;

/** Rutas del backend que responden aunque esté apagado (ruta exacta, ya normalizada). */
export const ALWAYS_ON_PATHS = ['/api/cron/daily'] as const;

/**
 * Normaliza la ruta para que `/API`, `//api`, `/%61pi` o `/admin;x` no se salten el
 * interruptor: decodifica, convierte `\` en `/`, quita los parámetros `;…` de cada segmento,
 * junta las barras repetidas y pasa a minúsculas.
 */
export function normalizePath(pathname: string): string {
  let path = pathname;
  try {
    path = decodeURIComponent(pathname);
  } catch {
    // Secuencia % mal formada: se compara tal cual.
  }
  return path
    .replace(/\\/g, '/')
    .replace(/;[^/]*/g, '')
    .replace(/\/{2,}/g, '/')
    .toLowerCase();
}

export function isBackendPath(pathname: string): boolean {
  const path = normalizePath(pathname);
  return BACKEND_PREFIXES.some(
    (prefix) => path === prefix || path.startsWith(`${prefix}/`) || path.startsWith(`${prefix}.`),
  );
}

/**
 * Valor de `BACKEND_ENABLED`. Solo `true` lo enciende; vacío o `false` lo apagan. Cualquier otro
 * valor (una errata) también lo apaga y se avisa en el log, en vez de romper todas las rutas.
 */
export function parseBackendEnabled(
  value: string | undefined,
  warn: (message: string) => void = (message) => console.warn(message),
): boolean {
  return parseFlag(value, () =>
    warn('[backend] BACKEND_ENABLED no es "true" ni "false": el backend queda apagado'),
  );
}

/** Interruptor booleano de entorno: solo `true` enciende; cualquier otro valor no vacío avisa. */
function parseFlag(value: string | undefined, onInvalid: () => void): boolean {
  const normalized = (value ?? '').trim().toLowerCase();
  if (normalized === 'true') return true;
  if (normalized !== '' && normalized !== 'false') onInvalid();
  return false;
}

/**
 * Rutas que solo usan los formularios públicos (contacto, contratación, newsletter y su reto
 * ALTCHA). Con `PUBLIC_FORMS_ENABLED` apagado responden 404 aunque el backend esté encendido:
 * así se puede abrir solo el panel de la banda sin tratar datos del público.
 */
export const PUBLIC_FORM_PREFIXES = [
  '/api/contact',
  '/api/booking',
  '/api/newsletter',
  '/api/altcha',
] as const;

export function isPublicFormPath(pathname: string): boolean {
  const path = normalizePath(pathname);
  return PUBLIC_FORM_PREFIXES.some(
    (prefix) => path === prefix || path.startsWith(`${prefix}/`) || path.startsWith(`${prefix}.`),
  );
}

/** Valor de `PUBLIC_FORMS_ENABLED`, con las mismas reglas que `BACKEND_ENABLED`. */
export function parsePublicFormsEnabled(
  value: string | undefined,
  warn: (message: string) => void = (message) => console.warn(message),
): boolean {
  return parseFlag(value, () =>
    warn('[backend] PUBLIC_FORMS_ENABLED no es "true" ni "false": los formularios quedan apagados'),
  );
}

function textResponse(status: number, body: string): Response {
  return new Response(body, {
    status,
    headers: { 'Content-Type': 'text/plain; charset=utf-8', ...API_HEADERS },
  });
}

export function notFound(): Response {
  return textResponse(404, 'Not Found');
}

export function forbidden(): Response {
  return textResponse(403, 'Forbidden');
}

export function isAlwaysOnPath(pathname: string): boolean {
  const path = normalizePath(pathname);
  return (ALWAYS_ON_PATHS as readonly string[]).includes(path);
}

/** Middleware de Astro que corta el backend si `isEnabled()` es `false` (salvo `ALWAYS_ON_PATHS`). */
export function backendGate(isEnabled: () => boolean): MiddlewareHandler {
  return (context, next) => {
    const { pathname } = context.url;
    if (isBackendPath(pathname) && !isAlwaysOnPath(pathname) && !isEnabled()) return notFound();
    return next();
  };
}

/** Middleware que corta las rutas de los formularios públicos si `isEnabled()` es `false`. */
export function publicFormsGate(isEnabled: () => boolean): MiddlewareHandler {
  return (context, next) => {
    if (isPublicFormPath(context.url.pathname) && !isEnabled()) return notFound();
    return next();
  };
}

/** `no-store` en toda respuesta de `/api` y `/admin`, la produzca quien la produzca. */
export function noStoreForBackend(): MiddlewareHandler {
  return async (context, next) => {
    const response = await next();
    return isBackendPath(context.url.pathname) ? withApiHeaders(response) : response;
  };
}

/**
 * Petición que modifica datos enviada desde otro sitio. Como `security.checkOrigin` de Astro,
 * pero para cualquier tipo de contenido (también JSON): `Sec-Fetch-Site` distinto de
 * `same-origin`/`none`, u `Origin` distinto del propio. Sin ninguna de las dos cabeceras se deja
 * pasar (clientes que no son navegadores); en la API, el paso `csrf` exige además el token.
 */
export function isCrossSiteRequest(request: Request, url: URL): boolean {
  if (SAFE_METHODS.has(request.method.toUpperCase())) return false;
  const site = request.headers.get('sec-fetch-site');
  if (site && site !== 'same-origin' && site !== 'none') return true;
  const origin = request.headers.get('origin');
  return origin !== null && origin !== url.origin;
}

/** Rechaza con 403 (y `no-store`) las peticiones de otro sitio a rutas bajo demanda. */
export function originCheck(): MiddlewareHandler {
  return (context, next) => {
    if (!context.isPrerendered && isCrossSiteRequest(context.request, context.url)) {
      return forbidden();
    }
    return next();
  };
}
