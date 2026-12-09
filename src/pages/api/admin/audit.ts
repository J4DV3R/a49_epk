import { getAuthRuntime, requireAuth, requireRole } from '@core/auth';
import { listAuditLog } from '@core/auth/audit';
import { pipeline } from '@core/http/pipeline';
import { json } from '@core/http/responses';

export const prerender = false;

const authUser = requireAuth();

/** Consulta el registro de auditoría (solo admin, RF-37, ADR-0002 §2.2). */
export const GET = pipeline(
  authUser,
  requireRole('read', 'audit'),
)(async (ctx) => {
  const params = ctx.url.searchParams;
  const rawLimit = Number(params.get('limit') ?? '50');
  const rawOffset = Number(params.get('offset') ?? '0');
  const entity = params.get('entity')?.trim() || undefined;
  const userId = params.get('user_id')?.trim() || undefined;

  const entries = await listAuditLog(getAuthRuntime().db, {
    limit: Number.isFinite(rawLimit) ? rawLimit : 50,
    offset: Number.isFinite(rawOffset) ? rawOffset : 0,
    ...(entity ? { entity } : {}),
    ...(userId ? { userId } : {}),
  });

  return json({ entries });
});
