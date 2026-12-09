import { and, eq, isNull } from 'drizzle-orm';
import { auditStep, getAuthRuntime, requireAuth, requireRole } from '@core/auth';
import { verifyPassword } from '@core/auth/passwords';
import { deleteAccountSchema } from '@core/auth/schemas';
import { buildClearSessionCookie } from '@core/auth/sessions';
import { softDeleteUser } from '@core/auth/users';
import { users } from '@core/db/schema';
import { UnauthorizedError } from '@core/http/errors';
import { pipeline } from '@core/http/pipeline';
import { noContent } from '@core/http/responses';
import { recordAudit } from '@core/http/steps/audit';
import { csrf } from '@core/http/steps/csrf';
import { validate } from '@core/http/steps/validate';

export const prerender = false;

const authUser = requireAuth();
const input = validate(deleteAccountSchema);

/**
 * Borra la propia cuenta (CU-19, ADR-0002 §2.1). Requiere confirmar la contraseña actual y
 * bloquea el borrado si sería el último administrador activo (409 `conflict`).
 */
export const DELETE = pipeline(
  authUser,
  requireRole('delete', 'account'),
  csrf(),
  input,
  auditStep(),
)(async (ctx) => {
  const principal = authUser.get(ctx);
  const { password } = input.get(ctx);
  const db = getAuthRuntime().db();

  const [user] = await db
    .select()
    .from(users)
    .where(and(eq(users.id, principal.userId), isNull(users.deleted_at)))
    .limit(1);

  if (!user || !(await verifyPassword(user.password_hash, password))) {
    throw new UnauthorizedError();
  }

  await softDeleteUser(db, user.id, ctx.now);

  recordAudit(ctx, {
    action: 'account.deleted',
    entity: 'users',
    entity_id: user.id,
  });

  return noContent({
    headers: { 'Set-Cookie': buildClearSessionCookie() },
  });
});
