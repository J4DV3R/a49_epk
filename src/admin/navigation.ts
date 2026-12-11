import type { Role } from '@core/domain/types';
import type { ModuleAdminAction } from '@core/modules';

/**
 * Navegación y filtrado por rol en la interfaz del panel (ADR-0002 §2.2, WP7).
 * Un editor no ve Módulos, Usuarios, Auditoría ni los módulos/acciones de solo admin
 * (p. ej. suscriptores y newsletter).
 */
export const ADMIN_ONLY_MODULES = new Set(['newsletter', 'subscribers']);

export interface AdminNavEntry {
  href: string;
  label: string;
  adminOnly?: boolean;
}

export interface NavModuleInput {
  key: string;
  label: string;
}

export interface AdminNavLabels {
  overview: string;
  sections: string;
  media: string;
  account: string;
  modules: string;
  users: string;
  audit: string;
}

export function isAdminOnlyModule(key: string): boolean {
  return ADMIN_ONLY_MODULES.has(key);
}

export function buildAdminNav(
  role: Role,
  modules: readonly NavModuleInput[],
  labels: AdminNavLabels,
): AdminNavEntry[] {
  const entries: AdminNavEntry[] = [{ href: '/admin', label: labels.overview }];

  for (const mod of modules) {
    if (isAdminOnlyModule(mod.key) && role !== 'admin') continue;
    entries.push({ href: `/admin/${mod.key}`, label: mod.label });
  }

  entries.push({ href: '/admin/bloques', label: labels.sections });
  entries.push({ href: '/admin/media', label: labels.media });
  entries.push({ href: '/admin/cuenta', label: labels.account });

  if (role === 'admin') {
    entries.push({ href: '/admin/modulos', label: labels.modules, adminOnly: true });
    entries.push({ href: '/admin/usuarios', label: labels.users, adminOnly: true });
    entries.push({ href: '/admin/auditoria', label: labels.audit, adminOnly: true });
  }

  return entries;
}

export function filterModuleActions(
  actions: readonly ModuleAdminAction[] | undefined,
  role: Role,
): ModuleAdminAction[] {
  if (!actions?.length) return [];
  return actions.filter((action) => !action.adminOnly || role === 'admin');
}
