import { auditStep, getAuthRuntime, requireAuth, requireRole } from '@core/auth';
import { buildClearSessionCookie } from '@core/auth/sessions';
import { NotFoundError } from '@core/http/errors';
import { pipeline } from '@core/http/pipeline';
import { noContent } from '@core/http/responses';
import { recordAudit } from '@core/http/steps/audit';
import { csrf } from '@core/http/steps/csrf';

export const prerender = false;

const authUser = requireAuth();

/** Revoca una sesión propia concreta (CU-19). */
export const DELETE = pipeline(
  authUser,
  requireRole('delete', 'account'),
  csrf(),
  auditStep(),
)(async (ctx) => {
  const principal = authUser.get(ctx);
  const id = ctx.astro?.params.id;
  if (!id) throw new NotFoundError();

  const revoked = await getAuthRuntime().sessions.revoke(id, principal.userId, ctx.now);
  if (!revoked) throw new NotFoundError();

  recordAudit(ctx, {
    action: 'account.session_revoked',
    entity: 'sessions',
    entity_id: id,
  });

  const headers =
    id === principal.sessionId ? { 'Set-Cookie': buildClearSessionCookie() } : undefined;
  return noContent(headers ? { headers } : {});
});
