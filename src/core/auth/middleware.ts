import type { MiddlewareHandler } from 'astro';
import { normalizePath } from '@core/http/backendGate';
import { readSessionCookie, type ResolvedSession, SessionService } from './sessions';

/**
 * Carga la sesión del panel en `context.locals.principal` únicamente para `/admin`,
 * `/api/admin` y `/api/account` (WP4).
 *
 * Las rutas públicas y los endpoints de autenticación previa (`/api/auth/*`) nunca reciben
 * carga de sesión desde el middleware ni tocan la base de datos.
 */
const SESSION_PREFIXES = ['/admin', '/api/admin', '/api/account'] as const;

export function isSessionPath(pathname: string): boolean {
  const path = normalizePath(pathname);
  return SESSION_PREFIXES.some((prefix) => path === prefix || path.startsWith(`${prefix}/`));
}

export type MiddlewareSessionResolver = (
  rawToken: string,
  now: Date,
) => Promise<ResolvedSession | null>;

export function sessionLoader(
  resolver: MiddlewareSessionResolver | SessionService | (() => SessionService),
): MiddlewareHandler {
  const resolveToken = async (rawToken: string, now: Date) => {
    if (typeof resolver === 'function' && resolver.length >= 1) {
      return (resolver as MiddlewareSessionResolver)(rawToken, now);
    }
    const service =
      typeof resolver === 'function' ? (resolver as () => SessionService)() : resolver;
    return service.resolve(rawToken, now);
  };

  return async (context, next) => {
    if (!isSessionPath(context.url.pathname)) {
      context.locals.principal = null;
      return next();
    }
    const token = readSessionCookie(context.request);
    if (!token) {
      context.locals.principal = null;
      return next();
    }
    try {
      context.locals.principal = await resolveToken(token, new Date());
    } catch {
      context.locals.principal = null;
    }
    return next();
  };
}
