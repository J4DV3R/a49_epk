import { z } from 'astro/zod';
import { getAuthRuntime, limitAuthIp, requireAuth, requireRole } from '@core/auth';
import { accessPolicy } from '@core/auth/rbac';
import { chunkCount, startUpload } from '@core/content/chunkedUpload';
import { slugId } from '@core/content/fields';
import { ForbiddenError } from '@core/http/errors';
import { pipeline } from '@core/http/pipeline';
import { json } from '@core/http/responses';
import { csrf } from '@core/http/steps/csrf';
import { validate } from '@core/http/steps/validate';

export const prerender = false;

const authUser = requireAuth();
const input = validate(
  z.strictObject({
    filename: z.string().trim().min(1).max(200),
    content_type: z.string().regex(/^[a-z]+\/[\w.+-]+$/),
    size: z.number().int().positive(),
    fields: z.record(z.string().max(40), z.string().max(500)).default({}),
    replace_id: slugId.optional(),
  }),
);

/** Abre una subida por trozos (archivos de más de unos 4,5 MB). */
export const POST = pipeline(
  limitAuthIp('admin-uploads-start', 20, 900),
  authUser,
  requireRole('create', 'media'),
  csrf(),
  input,
)(async (ctx) => {
  const data = input.get(ctx);
  const principal = authUser.get(ctx);
  if (data.replace_id && !accessPolicy.can(principal, 'update', 'media'))
    throw new ForbiddenError();
  const upload = await startUpload(getAuthRuntime().db(), principal.userId, data);
  return json({ upload: { id: upload.id, chunks: chunkCount(upload.size) } }, { status: 201 });
});
