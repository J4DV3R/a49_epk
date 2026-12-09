import { auditStep, getAuthRuntime, requireAuth } from '@core/auth';
import { buildClearSessionCookie } from '@core/auth/sessions';
import { pipeline } from '@core/http/pipeline';
import { noContent } from '@core/http/responses';
import { recordAudit } from '@core/http/steps/audit';
import { csrf } from '@core/http/steps/csrf';

export const prerender = false;

const authSession = requireAuth({ allowPending2fa: true });

/** Cierra la sesión actual, la revoca en base de datos y limpia la cookie. */
export const POST = pipeline(
  authSession,
  csrf(),
  auditStep(),
)(async (ctx) => {
  const principal = authSession.get(ctx);
  if (principal.sessionId) {
    await getAuthRuntime().sessions.revoke(principal.sessionId, principal.userId, ctx.now);
  }
  recordAudit(ctx, {
    action: 'auth.logout',
    entity: 'sessions',
    entity_id: principal.sessionId ?? null,
  });
  return noContent({
    headers: { 'Set-Cookie': buildClearSessionCookie() },
  });
});
