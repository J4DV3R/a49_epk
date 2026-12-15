import { auditStep, getAuthRuntime, limitAuthIp, requireAuth, requireRole } from '@core/auth';
import { getStorageAdapter } from '@core/adapters/storage';
import { accessPolicy } from '@core/auth/rbac';
import { assembleUpload, claimUpload } from '@core/content/chunkedUpload';
import { createMedia, replaceMedia } from '@core/content/mediaUpload';
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ServiceUnavailableError,
} from '@core/http/errors';
import { pipeline } from '@core/http/pipeline';
import { json } from '@core/http/responses';
import { recordAudit } from '@core/http/steps/audit';
import { csrf } from '@core/http/steps/csrf';

export const prerender = false;

const authUser = requireAuth();

/**
 * Termina una subida por trozos: junta el archivo y lo sube (nuevo, o sustituyendo al de
 * `replace_id`) como en `/api/admin/media`.
 */
export const POST = pipeline(
  limitAuthIp('admin-uploads-complete', 20, 900),
  authUser,
  requireRole('create', 'media'),
  csrf(),
  auditStep(),
)(async (ctx) => {
  const id = ctx.astro?.params.id;
  if (!id) throw new NotFoundError();
  const storage = getStorageAdapter();
  if (!storage) throw new ServiceUnavailableError();
  const runtime = getAuthRuntime();
  const db = runtime.db();
  const principal = authUser.get(ctx);
  const { upload, file, fields } = await assembleUpload(db, principal.userId, id);

  if (upload.replace_id && !accessPolicy.can(principal, 'update', 'media')) {
    throw new ForbiddenError();
  }
  // Reclama la subida de forma atómica antes de tocar GitHub: dos peticiones simultáneas no pueden duplicarla.
  if (!(await claimUpload(db, principal.userId, id))) {
    throw new ConflictError();
  }

  let result;
  if (upload.replace_id) {
    const replaced = await replaceMedia(db, storage, upload.replace_id, file, fields);
    result = { item: replaced.item, commit: replaced.commit };
    recordAudit(ctx, {
      action: 'media.replaced',
      entity: 'media',
      entity_id: replaced.item.id,
      diff: { from: replaced.previous, to: replaced.item.path },
    });
  } else {
    result = await createMedia(db, storage, file, fields);
    recordAudit(ctx, {
      action: 'media.uploaded',
      entity: 'media',
      entity_id: result.item.id,
      diff: { path: result.item.path, kind: result.item.kind },
    });
  }

  await runtime.eventBus().emit('media.committed', {
    path: result.item.path,
    commit: result.commit,
    userId: principal.userId,
  });
  return json(
    { item: result.item, commit: result.commit ?? null },
    { status: upload.replace_id ? 200 : 201 },
  );
});
