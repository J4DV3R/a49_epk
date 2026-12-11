import { auditStep, getAuthRuntime, requireAuth, requireRole } from '@core/auth';
import { getStorageAdapter, MAX_UPLOAD_BYTES } from '@core/adapters/storage';
import { incomingFileFrom, replaceMedia, uploadFieldsFrom } from '@core/content/mediaUpload';
import { BadRequestError, NotFoundError, ServiceUnavailableError } from '@core/http/errors';
import { createPipeline } from '@core/http/pipeline';
import { json } from '@core/http/responses';
import { recordAudit } from '@core/http/steps/audit';
import { csrf } from '@core/http/steps/csrf';

export const prerender = false;

const authUser = requireAuth();
const uploadPipeline = createPipeline({ maxBodyBytes: MAX_UPLOAD_BYTES + 256_000 });

/**
 * Sustituye el archivo de un elemento de la biblioteca conservando su id (CU-17): el cartel, la
 * foto o el rider cambian en todos los sitios donde se usan. Un solo commit `media:`.
 */
export const POST = uploadPipeline(
  authUser,
  requireRole('update', 'media'),
  csrf(),
  auditStep(),
)(async (ctx) => {
  const id = ctx.astro?.params.id;
  if (!id) throw new NotFoundError();
  const storage = getStorageAdapter();
  if (!storage) throw new ServiceUnavailableError();

  const body = await ctx.body();
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new BadRequestError();
  const form = body as Record<string, unknown>;
  const file = await incomingFileFrom(form.file);
  const runtime = getAuthRuntime();
  const { item, previous, commit } = await replaceMedia(
    runtime.db(),
    storage,
    id,
    file,
    uploadFieldsFrom(form),
  );

  await runtime.eventBus().emit('media.committed', {
    path: item.path,
    commit,
    userId: authUser.get(ctx).userId,
  });
  recordAudit(ctx, {
    action: 'media.replaced',
    entity: 'media',
    entity_id: id,
    diff: { from: previous, to: item.path },
  });

  return json({ item, commit: commit ?? null });
});
