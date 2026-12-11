import { z } from 'astro/zod';
import { auditStep, requireAuth, requireRole } from '@core/auth';
import { protectRepository } from '@core/auth/rbac';
import { slugId } from '@core/content/fields';
import { contentChanged } from '@core/http/contentChange';
import { BadRequestError } from '@core/http/errors';
import { pipeline } from '@core/http/pipeline';
import { json } from '@core/http/responses';
import { csrf } from '@core/http/steps/csrf';
import { validate } from '@core/http/steps/validate';
import { galleryItemsRepository } from '@modules/gallery/repository';
import { localizedText } from '@modules/gallery/schema';

export const prerender = false;

const authUser = requireAuth();
const input = validate(
  z.strictObject({
    gallery_id: slugId,
    media_id: slugId,
    caption: localizedText.nullable().optional(),
  }),
);

/** Fotos de una galería (`?gallery=<id>`), por posición (CU-15). */
export const GET = pipeline(
  authUser,
  requireRole('read', 'content'),
)(async (ctx) => {
  const gallery = ctx.astro?.url.searchParams.get('gallery');
  if (!gallery || !slugId.safeParse(gallery).success) throw new BadRequestError();
  const repo = protectRepository(galleryItemsRepository, authUser.get(ctx), 'content');
  const items = await repo.list({ where: { gallery_id: gallery } });
  return json({ items: items.sort((a, b) => a.position - b.position) });
});

/** Añade una foto de la biblioteca al final de la galería. */
export const POST = pipeline(
  authUser,
  requireRole('create', 'content'),
  csrf(),
  input,
  auditStep(),
)(async (ctx) => {
  const principal = authUser.get(ctx);
  const repo = protectRepository(galleryItemsRepository, principal, 'content');
  const data = input.get(ctx);
  const current = await repo.list({ where: { gallery_id: data.gallery_id } });
  const position = current.reduce((max, item) => Math.max(max, item.position + 1), 0);
  const item = await repo.create({ ...data, position });
  await contentChanged(ctx, {
    entity: 'gallery_items',
    id: item.id,
    operation: 'create',
    userId: principal.userId,
  });
  return json({ item }, { status: 201 });
});
