import type { Id, Role } from '@core/domain/types';
import { UnauthorizedError } from '../errors';
import { slot, type PipelineContext, type Step } from '../pipeline';

/**
 * Autenticación: punto de extensión para WP4. Este paso solo exige que haya una cuenta y la deja
 * disponible para los pasos siguientes (`rbac`, `csrf`, `audit`) y el handler. Cómo se obtiene
 * (cookie `__Host-a49_session`, estado `pending_2fa`, caducidad, rotación) lo implementa WP4
 * con un `SessionResolver`.
 */
export interface Principal {
  userId: Id;
  role: Role;
  /** Identificador de la sesión (sin el valor de la cookie). */
  sessionId?: string;
  /** `pending_2fa` solo sirve para `/api/auth/2fa` (ADR-0002 §2.1). */
  state?: 'pending_2fa' | 'active';
  /** Token sincronizador de CSRF guardado en la sesión (R-08). */
  csrfToken?: string;
}

export interface SessionResolver {
  /** La cuenta de la petición, o `null` si no hay sesión válida. */
  resolve(ctx: PipelineContext): Promise<Principal | null>;
}

export const principalSlot = slot<Principal>('principal');

export interface AuthOptions {
  /** Acepta sesiones `pending_2fa` (solo el endpoint del segundo factor). */
  allowPending2fa?: boolean;
}

export type AuthStep = Step & { get(ctx: PipelineContext): Principal };

export function auth(
  resolver: SessionResolver | (() => SessionResolver),
  { allowPending2fa = false }: AuthOptions = {},
): AuthStep {
  const step: Step = async (ctx, next) => {
    const sessions = typeof resolver === 'function' ? resolver() : resolver;
    const principal = await sessions.resolve(ctx);
    if (!principal) throw new UnauthorizedError();
    if (principal.state === 'pending_2fa' && !allowPending2fa) throw new UnauthorizedError();
    principalSlot.set(ctx, principal);
    return next();
  };
  return Object.assign(step, { get: principalSlot.get });
}
