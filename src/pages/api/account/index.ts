import { and, eq, isNull } from 'drizzle-orm';
import { auditStep, getAuthRuntime, limitAuthIp, requireAuth, requireRole } from '@core/auth';
import { recordFailedAttempt } from '@core/auth/lockout';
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
import { ipHashOf } from '@core/http/steps/rateLimit';
import { validate } from '@core/http/steps/validate';

export const prerender = false;

const authUser = requireAuth();
const input = validate(deleteAccountSchema);

/**
 * Borra la propia cuenta (CU-19, ADR-0002 §2.1). Requiere confirmar la contraseña actual y
 * bloquea el borrado si sería el último administrador activo (409 `conflict`).
 */
export const DELETE = pipeline(
  limitAuthIp('account-delete', 5, 900),
  authUser,
  requireRole('delete', 'account'),
  csrf(),
  input,
  auditStep(),
)(async (ctx) => {
  const principal = authUser.get(ctx);
  const { password } = input.get(ctx);
  const runtime = getAuthRuntime();
  const db = runtime.db();

  const [user] = await db
    .select()
    .from(users)
    .where(and(eq(users.id, principal.userId), isNull(users.deleted_at)))
    .limit(1);

  if (!user || !(await verifyPassword(user.password_hash, password))) {
    if (user) await recordFailedAttempt(db, user.id, ctx.now);
    await runtime.auditSink
      .record({
        user_id: user?.id ?? null,
        action: 'account.delete_failed',
        entity: 'users',
        entity_id: principal.userId,
        ip_hash: ipHashOf(ctx, runtime.ipHasher),
        at: ctx.now,
      })
      .catch(() => undefined);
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
