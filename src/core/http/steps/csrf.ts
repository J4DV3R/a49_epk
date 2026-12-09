import { createHash, timingSafeEqual } from 'node:crypto';
import { ForbiddenError } from '../errors';
import type { PipelineContext, Step } from '../pipeline';
import { principalSlot } from './auth';

/**
 * Protección CSRF (ADR-0002, R-08), sin segunda cookie:
 * 1. `Origin` obligatorio e igual al origen del propio sitio.
 * 2. `Sec-Fetch-Site`, si el navegador lo envía, tiene que ser `same-origin`.
 * 3. Token sincronizador guardado en la sesión y enviado en la cabecera `X-CSRF-Token`.
 *
 * Los métodos seguros (GET, HEAD, OPTIONS) no se comprueban: no deben cambiar nada.
 * El token esperado lo da WP4 (por defecto, `Principal.csrfToken` de la sesión); con
 * `token: false` solo se comprueba el origen (formularios públicos sin sesión).
 */
export const CSRF_HEADER = 'X-CSRF-Token';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

type ExpectedToken = (
  ctx: PipelineContext,
) => string | null | undefined | Promise<string | null | undefined>;

export interface CsrfOptions {
  token?: false | ExpectedToken;
}

const sessionToken: ExpectedToken = (ctx) => principalSlot.peek(ctx)?.csrfToken;

function sameSecret(received: string, expected: string): boolean {
  // Se comparan los hashes para que la longitud no filtre información.
  const a = createHash('sha256').update(received).digest();
  const b = createHash('sha256').update(expected).digest();
  return timingSafeEqual(a, b);
}

export function csrf({ token = sessionToken }: CsrfOptions = {}): Step {
  return async (ctx, next) => {
    if (SAFE_METHODS.has(ctx.method)) return next();

    const origin = ctx.request.headers.get('origin');
    if (!origin || origin !== ctx.url.origin) throw new ForbiddenError();

    const site = ctx.request.headers.get('sec-fetch-site');
    if (site !== null && site !== 'same-origin') throw new ForbiddenError();

    if (token !== false) {
      const expected = await token(ctx);
      const received = ctx.request.headers.get(CSRF_HEADER);
      if (!expected || !received || !sameSecret(received, expected)) throw new ForbiddenError();
    }
    return next();
  };
}
