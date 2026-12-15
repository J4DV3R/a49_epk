import { getAuthRuntime, limitAuthIp, requireAuth, requireRole } from '@core/auth';
import { MAX_UPLOAD_BYTES } from '@core/adapters/storage';
import { putChunk } from '@core/content/chunkedUpload';
import { BadRequestError, NotFoundError, ValidationError } from '@core/http/errors';
import { createPipeline } from '@core/http/pipeline';
import { noContent } from '@core/http/responses';
import { csrf } from '@core/http/steps/csrf';

export const prerender = false;

const authUser = requireAuth();
const chunkPipeline = createPipeline({ maxBodyBytes: MAX_UPLOAD_BYTES });

/** Un trozo de una subida (`chunk`, multipart). */
export const POST = chunkPipeline(
  limitAuthIp('admin-uploads-chunk', 120, 900),
  authUser,
  requireRole('create', 'media'),
  csrf(),
)(async (ctx) => {
  const id = ctx.astro?.params.id;
  const index = Number(ctx.astro?.params.index);
  if (!id) throw new NotFoundError();
  const body = await ctx.body();
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new BadRequestError();
  const chunk = (body as Record<string, unknown>).chunk;
  if (!(chunk instanceof Blob)) throw new ValidationError(['chunk']);
  await putChunk(
    getAuthRuntime().db(),
    authUser.get(ctx).userId,
    id,
    index,
    new Uint8Array(await chunk.arrayBuffer()),
  );
  return noContent();
});
