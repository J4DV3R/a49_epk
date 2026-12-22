import { auditStep, getAuthRuntime, requireAuth, requireRole } from '@core/auth';
import { updateModulesSchema } from '@core/auth/schemas';
import { ValidationError } from '@core/http/errors';
import { resolveSettings, type ModuleSettings } from '@core/modules';
import { pipeline } from '@core/http/pipeline';
import { json } from '@core/http/responses';
import { recordAudit } from '@core/http/steps/audit';
import { csrf } from '@core/http/steps/csrf';
import { validate } from '@core/http/steps/validate';
import { SettingsRepository } from '@core/repo/SettingsRepository';
import { registry } from '@modules/index';

export const prerender = false;

const authUser = requireAuth();
const input = validate(updateModulesSchema);

/** Lista y configura la activación y orden de los módulos (solo admin, RF-44). */
export const GET = pipeline(
  authUser,
  requireRole('read', 'modules'),
)(async () => {
  const repo = new SettingsRepository(getAuthRuntime().db);
  const saved = await repo.load();
  // Los de `audience: 'admin'` (Salas) no salen en la web: no hay nada que activar ni ordenar.
  const modules = registry.list('public').map((mod) => ({
    key: mod.key,
    audience: mod.audience,
    admin: mod.admin ?? null,
    ...resolveSettings(mod, saved[mod.key]),
  }));
  return json({ modules });
});

export const PATCH = pipeline(
  authUser,
  requireRole('update', 'modules'),
  csrf(),
  input,
  auditStep(),
)(async (ctx) => {
  const patch = input.get(ctx);
  const invalidKeys = Object.keys(patch).filter((key) => !registry.get(key));
  if (invalidKeys.length > 0) throw new ValidationError(invalidKeys);

  const runtime = getAuthRuntime();
  const repo = new SettingsRepository(runtime.db);
  const current = await repo.load();
  const merged: Record<string, Partial<ModuleSettings>> = {};
  for (const key of Object.keys(current)) {
    const existing = Object.hasOwn(current, key) ? current[key] : undefined;
    if (registry.get(key) && existing) {
      merged[key] = existing;
    }
  }
  for (const [key, value] of Object.entries(patch)) {
    if (!registry.get(key)) continue;
    const base = Object.hasOwn(current, key) ? current[key] : undefined;
    merged[key] = { ...base, ...value };
  }
  await repo.saveModuleSettings(merged);
  await runtime.eventBus().emit('content.saved', {
    entity: 'settings',
    id: '1',
    operation: 'update',
    userId: authUser.get(ctx).userId,
  });
  recordAudit(ctx, {
    action: 'modules.updated',
    entity: 'settings',
    entity_id: '1',
    diff: patch,
  });
  return json({ modules: merged });
});
