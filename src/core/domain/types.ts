/** Tipos base del dominio, compartidos por el servidor, el build y el cliente. */

/** Roles de las cuentas del panel (ampliable). */
export const ROLES = ['admin', 'editor'] as const;
export type Role = (typeof ROLES)[number];

/** Acciones sobre el contenido que se autorizan por rol (RBAC). */
export const ACTIONS = ['read', 'create', 'update', 'delete', 'publish'] as const;
export type Action = (typeof ACTIONS)[number];

/** Identificador de una entidad persistida. */
export type Id = string;
