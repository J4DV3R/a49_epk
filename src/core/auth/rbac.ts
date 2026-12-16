import type { Role } from '@core/domain/types';
import { ForbiddenError } from '@core/http/errors';
import type { AccessPolicy } from '@core/http/steps/rbac';
import type { Principal } from '@core/http/steps/auth';
import type { Repository } from '@core/repo/Repository';

/**
 * Política RBAC y Proxy de protección (ADR-0002 §2.2, diseño 4.4).
 *
 * Matriz de permisos:
 * - CRUD de contenido de los módulos (`content`): Admin, Editor
 * - Media (`media`): Admin, Editor
 * - Publicar ahora (`publish`): Admin, Editor
 * - Mis sesiones y borrar mi cuenta (`account`): Admin, Editor
 * - Activar, desactivar y ordenar módulos (`modules`): solo Admin
 * - Usuarios (`users`): solo Admin
 * - Consultar auditoría (`audit`): solo Admin
 * - Suscriptores (`subscribers`): solo Admin
 * - Enviar aviso por newsletter (`newsletter`): solo Admin
 */
const ROLE_PERMISSIONS: Readonly<Record<Role, Readonly<Record<string, ReadonlySet<string>>>>> = {
  admin: {
    content: new Set(['read', 'create', 'update', 'delete']),
    media: new Set(['read', 'create', 'update', 'delete']),
    publish: new Set(['read', 'publish']),
    account: new Set(['read', 'delete']),
    modules: new Set(['read', 'update']),
    users: new Set(['read', 'create', 'update', 'delete']),
    audit: new Set(['read']),
    subscribers: new Set(['read', 'delete', 'export']),
    newsletter: new Set(['read', 'create', 'update', 'delete', 'publish', 'send']),
  },
  editor: {
    content: new Set(['read', 'create', 'update', 'delete']),
    media: new Set(['read', 'create', 'update', 'delete']),
    publish: new Set(['read', 'publish']),
    account: new Set(['read', 'delete']),
  },
};

/** Recurso RBAC de un módulo del panel: `newsletter` y `subscribers` tienen el suyo; el resto es `content`. */
export function moduleResource(key: string): string {
  return key === 'newsletter' || key === 'subscribers' ? key : 'content';
}

export class A49AccessPolicy implements AccessPolicy {
  can(principal: Principal, action: string, resource: string): boolean {
    if (principal.state === 'pending_2fa') return false;
    const rolePermissions = ROLE_PERMISSIONS[principal.role];
    if (!rolePermissions) return false;
    return rolePermissions[resource]?.has(action) ?? false;
  }
}

export const accessPolicy: AccessPolicy = new A49AccessPolicy();

const METHOD_ACTION: Readonly<Record<string | symbol, string>> = {
  list: 'read',
  listPublished: 'read',
  get: 'read',
  getPublished: 'read',
  create: 'create',
  update: 'update',
  delete: 'delete',
};

/**
 * Proxy de protección (diseño 4.4): envuelve un `Repository<T>` y comprueba `policy.can(...)`
 * en cada operación antes de delegar en el repositorio real.
 */
export function protectRepository<T, R extends Repository<T> = Repository<T>>(
  repository: R,
  principal: Principal,
  resource: string,
  policy: AccessPolicy = accessPolicy,
): R {
  return new Proxy(repository, {
    get(target, prop, receiver) {
      const value = Reflect.get(target, prop, receiver);
      if (typeof value !== 'function') return value;
      const action = METHOD_ACTION[prop];
      if (!action) return value.bind(target);
      return (...args: unknown[]) => {
        if (!policy.can(principal, action, resource)) {
          throw new ForbiddenError();
        }
        return (value as (...params: unknown[]) => unknown).apply(target, args);
      };
    },
  });
}
