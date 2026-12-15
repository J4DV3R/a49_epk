import { and, eq, inArray, sql } from 'drizzle-orm';
import { z } from 'astro/zod';
import { auditStep, getAuthRuntime, requireAuth, requireRole } from '@core/auth';
import { protectRepository } from '@core/auth/rbac';
import { galleryItems } from '@core/db/schema';
import { slugId } from '@core/content/fields';
import { contentChanged } from '@core/http/contentChange';
import { ValidationError } from '@core/http/errors';
import { pipeline } from '@core/http/pipeline';
import { json } from '@core/http/responses';
import { csrf } from '@core/http/steps/csrf';
import { validate } from '@core/http/steps/validate';
import { galleryItemsRepository } from '@modules/gallery/repository';

export const prerender = false;

const authUser = requireAuth();
const input = validate(
  z.strictObject({ gallery_id: slugId, ids: z.array(slugId).min(1).max(500) }),
);

/** Nuevo orden de las fotos de una galería: `ids` con todas sus fotos, en el orden deseado. */
export const POST = pipeline(
  authUser,
  requireRole('update', 'content'),
  csrf(),
  input,
  auditStep(),
)(async (ctx) => {
  const principal = authUser.get(ctx);
  const repo = protectRepository(galleryItemsRepository, principal, 'content');
  const { gallery_id, ids } = input.get(ctx);
  const current = await repo.list({ where: { gallery_id } });
  const known = new Set(current.map((item) => item.id));
  if (
    ids.length !== known.size ||
    new Set(ids).size !== ids.length ||
    ids.some((id) => !known.has(id))
  ) {
    throw new ValidationError(['ids']);
  }
  const cases = sql.join(
    ids.map(
      (id, position) => sql`when ${galleryItems.id} = ${id} then ${sql.raw(String(position))}`,
    ),
    sql` `,
  );
  await getAuthRuntime()
    .db()
    .update(galleryItems)
    .set({ position: sql`case ${cases} end` })
    .where(and(eq(galleryItems.gallery_id, gallery_id), inArray(galleryItems.id, [...ids])));
  await contentChanged(ctx, {
    entity: 'galleries',
    id: gallery_id,
    operation: 'update',
    userId: principal.userId,
    diff: { order: ids },
  });
  const items = await repo.list({ where: { gallery_id } });
  return json({ items: items.sort((a, b) => a.position - b.position) });
});
