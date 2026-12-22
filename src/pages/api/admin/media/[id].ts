import { eq } from 'drizzle-orm';
import { auditStep, getAuthRuntime, requireAuth, requireRole } from '@core/auth';
import { getStorageAdapter, isAllowedPath } from '@core/adapters/storage';
import { mediaMetaUpdateSchema } from '@core/content/media';
import { assertPublishableFields } from '@core/content/publishable';
import { media } from '@core/db/schema';
import { usagesOf } from '@core/content/mediaUsages';
import { ConflictError, NotFoundError } from '@core/http/errors';
import { pipeline } from '@core/http/pipeline';
import { json, noContent } from '@core/http/responses';
import { recordAudit } from '@core/http/steps/audit';
import { csrf } from '@core/http/steps/csrf';
import { validate } from '@core/http/steps/validate';

export const prerender = false;

const authUser = requireAuth();
const input = validate(mediaMetaUpdateSchema);

export const PATCH = pipeline(
  authUser,
  requireRole('update', 'media'),
  csrf(),
  input,
  auditStep(),
)(async (ctx) => {
  const id = ctx.astro?.params.id;
  if (!id) throw new NotFoundError();
  const patch = input.get(ctx);
  assertPublishableFields(patch);
  const runtime = getAuthRuntime();

  const [updated] = await runtime.db().update(media).set(patch).where(eq(media.id, id)).returning();
  if (!updated) throw new NotFoundError();

  await runtime.eventBus().emit('content.saved', {
    entity: 'media',
    id,
    operation: 'update',
    userId: authUser.get(ctx).userId,
  });

  recordAudit(ctx, {
    action: 'media.updated',
    entity: 'media',
    entity_id: id,
    diff: patch,
  });

  return json({ item: updated });
});

export const DELETE = pipeline(
  authUser,
  requireRole('delete', 'media'),
  csrf(),
  auditStep(),
)(async (ctx) => {
  const id = ctx.astro?.params.id;
  if (!id) throw new NotFoundError();
  const runtime = getAuthRuntime();

  // Un archivo que la web usa no se borra: se quita de esos sitios o se sustituye (409).
  if ((await usagesOf(runtime.db(), id)).length > 0) throw new ConflictError();

  const [deleted] = await runtime
    .db()
    .delete(media)
    .where(eq(media.id, id))
    .returning({ id: media.id, path: media.path });
  if (!deleted) throw new NotFoundError();

  if (isAllowedPath(deleted.path)) {
    const storage = getStorageAdapter();
    await storage?.delete(deleted.path);
  }

  await runtime.eventBus().emit('content.deleted', {
    entity: 'media',
    id,
    userId: authUser.get(ctx).userId,
  });

  recordAudit(ctx, {
    action: 'media.deleted',
    entity: 'media',
    entity_id: id,
    diff: { path: deleted.path },
  });

  return noContent();
});
