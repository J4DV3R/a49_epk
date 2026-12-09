import { getAuthRuntime, requireAuth, requireRole } from '@core/auth';
import { pipeline } from '@core/http/pipeline';
import { json } from '@core/http/responses';

export const prerender = false;

const authUser = requireAuth();

/** Lista las sesiones abiertas de la propia cuenta (CU-19). */
export const GET = pipeline(
  authUser,
  requireRole('read', 'account'),
)(async (ctx) => {
  const principal = authUser.get(ctx);
  const sessions = await getAuthRuntime().sessions.listForUser(
    principal.userId,
    principal.sessionId,
    ctx.now,
  );
  return json({ sessions });
});
