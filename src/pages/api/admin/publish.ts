import { auditStep, getAuthRuntime, requireAuth, requireRole } from '@core/auth';
import { ServiceUnavailableError, TooManyRequestsError } from '@core/http/errors';
import { pipeline } from '@core/http/pipeline';
import { json } from '@core/http/responses';
import { recordAudit } from '@core/http/steps/audit';
import { csrf } from '@core/http/steps/csrf';

export const prerender = false;

const authUser = requireAuth();

/** Estado de publicación ("cambios sin publicar", R-09). */
export const GET = pipeline(
  authUser,
  requireRole('read', 'publish'),
)(async () => {
  const status = await getAuthRuntime().publishService().status();
  return json(status);
});

/** Botón "Publicar ahora" (RF-34, R-09: como mucho una cada 60 s). */
export const POST = pipeline(
  authUser,
  requireRole('publish', 'publish'),
  csrf(),
  auditStep(),
)(async (ctx) => {
  const result = await getAuthRuntime().publishService().publish();
  if (result.status === 'throttled') {
    throw new TooManyRequestsError(result.retryAfterSeconds);
  }
  if (result.status === 'failed') {
    throw new ServiceUnavailableError();
  }
  recordAudit(ctx, {
    action: 'publish.triggered',
    entity: 'settings',
    entity_id: '1',
    diff: { at: result.at.toISOString() },
  });
  return json({ ok: true, at: result.at.toISOString() });
});
