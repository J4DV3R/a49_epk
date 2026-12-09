import { auditStep, getAuthRuntime, requireAuth, requireRole } from '@core/auth';
import { createPasswordReset } from '@core/auth/recovery';
import { NotFoundError } from '@core/http/errors';
import { pipeline } from '@core/http/pipeline';
import { json } from '@core/http/responses';
import { recordAudit } from '@core/http/steps/audit';
import { csrf } from '@core/http/steps/csrf';

export const prerender = false;

const authUser = requireAuth();

/** Genera un enlace de restablecimiento asistido (30 min, un solo uso) para entregar en mano (CU-13). */
export const POST = pipeline(
  authUser,
  requireRole('update', 'users'),
  csrf(),
  auditStep(),
)(async (ctx) => {
  const id = ctx.astro?.params.id;
  if (!id) throw new NotFoundError();
  const principal = authUser.get(ctx);

  const created = await createPasswordReset(
    getAuthRuntime().db(),
    { userId: id, createdBy: principal.userId },
    ctx.now,
  );

  recordAudit(ctx, {
    action: 'users.reset_created',
    entity: 'password_resets',
    entity_id: created.id,
    diff: { userId: id },
  });

  return json(
    {
      reset: {
        id: created.id,
        userId: created.userId,
        expiresAt: created.expiresAt.toISOString(),
        resetPath: created.resetPath,
        reset_url: new URL(created.resetPath, ctx.url.origin).toString(),
      },
    },
    { status: 201 },
  );
});
