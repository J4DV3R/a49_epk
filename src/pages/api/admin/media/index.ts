import { asc } from 'drizzle-orm';
import { auditStep, getAuthRuntime, requireAuth, requireRole } from '@core/auth';
import { getStorageAdapter, MAX_UPLOAD_BYTES } from '@core/adapters/storage';
import { createMedia, incomingFileFrom, uploadFieldsFrom } from '@core/content/mediaUpload';
import { media } from '@core/db/schema';
import { BadRequestError, ServiceUnavailableError } from '@core/http/errors';
import { createPipeline } from '@core/http/pipeline';
import { json } from '@core/http/responses';
import { recordAudit } from '@core/http/steps/audit';
import { csrf } from '@core/http/steps/csrf';

export const prerender = false;

const authUser = requireAuth();
const uploadPipeline = createPipeline({ maxBodyBytes: MAX_UPLOAD_BYTES + 256_000 });

export const GET = uploadPipeline(
  authUser,
  requireRole('read', 'media'),
)(async () => {
  const items = await getAuthRuntime().db().select().from(media).orderBy(asc(media.created_at));
  return json({ items });
});

/**
 * Sube un archivo mediante `StorageAdapter` (ADR-0002 §1.2, RF-35), guarda sus metadatos
 * en `media` y emite `media.committed`. Los archivos grandes van por `/api/admin/uploads`.
 */
export const POST = uploadPipeline(
  authUser,
  requireRole('create', 'media'),
  csrf(),
  auditStep(),
)(async (ctx) => {
  const storage = getStorageAdapter();
  if (!storage) throw new ServiceUnavailableError();

  const body = await ctx.body();
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new BadRequestError();
  }
  const form = body as Record<string, unknown>;
  const file = await incomingFileFrom(form.file);
  const fields = uploadFieldsFrom(form);
  const runtime = getAuthRuntime();
  const { item, commit } = await createMedia(runtime.db(), storage, file, fields);

  await runtime.eventBus().emit('media.committed', {
    path: item.path,
    commit,
    userId: authUser.get(ctx).userId,
  });
  recordAudit(ctx, {
    action: 'media.uploaded',
    entity: 'media',
    entity_id: item.id,
    diff: { path: item.path, kind: item.kind },
  });

  return json({ item, commit: commit ?? null }, { status: 201 });
});
