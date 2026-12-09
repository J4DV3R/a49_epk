import { auditStep, getAuthRuntime, requireAuth, requireRole } from '@core/auth';
import { updateUserRoleSchema } from '@core/auth/schemas';
import { softDeleteUser, updateUserRole } from '@core/auth/users';
import { ConflictError, NotFoundError } from '@core/http/errors';
import { pipeline } from '@core/http/pipeline';
import { json, noContent } from '@core/http/responses';
import { recordAudit } from '@core/http/steps/audit';
import { csrf } from '@core/http/steps/csrf';
import { validate } from '@core/http/steps/validate';

export const prerender = false;

const authUser = requireAuth();
const input = validate(updateUserRoleSchema);

/** Cambia el rol de una cuenta (solo admin; protege que quede al menos un admin activo). */
export const PATCH = pipeline(
  authUser,
  requireRole('update', 'users'),
  csrf(),
  input,
  auditStep(),
)(async (ctx) => {
  const id = ctx.astro?.params.id;
  if (!id) throw new NotFoundError();
  const { role } = input.get(ctx);
  const updated = await updateUserRole(getAuthRuntime().db(), id, role);

  recordAudit(ctx, {
    action: 'users.role_updated',
    entity: 'users',
    entity_id: id,
    diff: { role },
  });

  return json({ user: updated });
});

/** Borra una cuenta y cierra sus sesiones (solo admin; la propia cuenta se borra en `/api/account`). */
export const DELETE = pipeline(
  authUser,
  requireRole('delete', 'users'),
  csrf(),
  auditStep(),
)(async (ctx) => {
  const id = ctx.astro?.params.id;
  if (!id) throw new NotFoundError();
  const principal = authUser.get(ctx);
  if (id === principal.userId) throw new ConflictError();

  const deleted = await softDeleteUser(getAuthRuntime().db(), id, ctx.now);

  recordAudit(ctx, {
    action: 'users.deleted',
    entity: 'users',
    entity_id: id,
    diff: { previousRole: deleted.previousRole },
  });

  return noContent();
});
