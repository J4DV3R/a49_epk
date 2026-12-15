import { getAuthRuntime, limitAuthIp, requireAuth, requireRole } from '@core/auth';
import { cancelUpload } from '@core/content/chunkedUpload';
import { NotFoundError } from '@core/http/errors';
import { pipeline } from '@core/http/pipeline';
import { noContent } from '@core/http/responses';
import { csrf } from '@core/http/steps/csrf';

export const prerender = false;

const authUser = requireAuth();

/** Cancela una subida por trozos abierta por la propia persona y limpia sus trozos. */
export const DELETE = pipeline(
  limitAuthIp('admin-uploads-cancel', 30, 900),
  authUser,
  requireRole('create', 'media'),
  csrf(),
)(async (ctx) => {
  const id = ctx.astro?.params.id;
  if (!id) throw new NotFoundError();
  await cancelUpload(getAuthRuntime().db(), authUser.get(ctx).userId, id);
  return noContent();
});
