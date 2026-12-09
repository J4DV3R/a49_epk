import { ForbiddenError, UnauthorizedError } from '../errors';
import type { PipelineContext, Step } from '../pipeline';
import { principalSlot, type Principal } from './auth';

/**
 * Autorización por rol: punto de extensión para WP4, que aporta la política con la matriz de
 * ADR-0002 §2.2 (y el Proxy de protección sobre los repositorios del panel). Este paso solo
 * pregunta a la política y responde 403 genérico si no hay permiso.
 */
export interface AccessPolicy {
  can(principal: Principal, action: string, resource: string): boolean | Promise<boolean>;
}

export function rbac(
  policy: AccessPolicy | (() => AccessPolicy),
  action: string,
  resource: string | ((ctx: PipelineContext) => string),
): Step {
  return async (ctx, next) => {
    const principal = principalSlot.peek(ctx);
    if (!principal) throw new UnauthorizedError();
    const rules = typeof policy === 'function' ? policy() : policy;
    const target = typeof resource === 'function' ? resource(ctx) : resource;
    if (!(await rules.can(principal, action, target))) throw new ForbiddenError();
    return next();
  };
}
