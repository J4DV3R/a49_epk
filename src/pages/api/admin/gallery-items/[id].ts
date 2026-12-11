import { auditStep, requireAuth, requireRole } from '@core/auth';
import { protectRepository } from '@core/auth/rbac';
import { contentChanged } from '@core/http/contentChange';
import { NotFoundError } from '@core/http/errors';
import { pipeline, type PipelineContext } from '@core/http/pipeline';
import { json, noContent } from '@core/http/responses';
import { csrf } from '@core/http/steps/csrf';
import { validate } from '@core/http/steps/validate';
import { galleryItemsRepository } from '@modules/gallery/repository';
import { galleryItemUpdateSchema } from '@modules/gallery/schema';

export const prerender = false;

const authUser = requireAuth();
const input = validate(galleryItemUpdateSchema);

function idOf(ctx: PipelineContext): string {
  const id = ctx.astro?.params.id;
  if (!id) throw new NotFoundError();
  return id;
}

/** Cambia el pie (o la posición) de una foto de la galería. */
export const PATCH = pipeline(
  authUser,
  requireRole('update', 'content'),
  csrf(),
  input,
  auditStep(),
)(async (ctx) => {
  const principal = authUser.get(ctx);
  const id = idOf(ctx);
  const repo = protectRepository(galleryItemsRepository, principal, 'content');
  const item = await repo.update(id, input.get(ctx));
  await contentChanged(ctx, {
    entity: 'gallery_items',
    id,
    operation: 'update',
    userId: principal.userId,
  });
  return json({ item });
});

/** Quita la foto de la galería (el archivo sigue en la biblioteca). */
export const DELETE = pipeline(
  authUser,
  requireRole('delete', 'content'),
  csrf(),
  auditStep(),
)(async (ctx) => {
  const principal = authUser.get(ctx);
  const id = idOf(ctx);
  const repo = protectRepository(galleryItemsRepository, principal, 'content');
  await repo.delete(id);
  await contentChanged(ctx, {
    entity: 'gallery_items',
    id,
    operation: 'delete',
    userId: principal.userId,
  });
  return noContent();
});
