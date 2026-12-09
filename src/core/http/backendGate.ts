import type { MiddlewareHandler } from 'astro';

/**
 * Interruptor del backend (ADR-0002 §1.4): mientras `BACKEND_ENABLED` sea `false`, `/api/*` y
 * `/admin/*` responden 404 como si no existieran. Así el Hito 1 publica solo la parte estática
 * aunque el código del backend esté integrado.
 */
export const BACKEND_PREFIXES = ['/api', '/admin'] as const;

/** Normaliza la ruta para que `/API`, `//api` o `/%61pi` no se salten el interruptor. */
export function normalizePath(pathname: string): string {
  let path = pathname;
  try {
    path = decodeURIComponent(pathname);
  } catch {
    // Secuencia % mal formada: se compara tal cual.
  }
  return path
    .replace(/\\/g, '/')
    .replace(/\/{2,}/g, '/')
    .toLowerCase();
}

export function isBackendPath(pathname: string): boolean {
  const path = normalizePath(pathname);
  return BACKEND_PREFIXES.some(
    (prefix) => path === prefix || path.startsWith(`${prefix}/`) || path.startsWith(`${prefix}.`),
  );
}

export function notFound(): Response {
  return new Response('Not Found', {
    status: 404,
    headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}

/** Middleware de Astro que corta el backend si `isEnabled()` es `false`. */
export function backendGate(isEnabled: () => boolean): MiddlewareHandler {
  return (context, next) => {
    if (isBackendPath(context.url.pathname) && !isEnabled()) return notFound();
    return next();
  };
}
