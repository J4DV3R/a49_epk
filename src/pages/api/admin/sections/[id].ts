import { z } from 'astro/zod';
import { auditStep, requireAuth, requireRole } from '@core/auth';
import { protectRepository } from '@core/auth/rbac';
import { paragraphSchema, sectionUpdateSchema } from '@core/content/sections';
import { sectionsRepository } from '@core/content/sectionsRepository';
import { contentChanged } from '@core/http/contentChange';
import { NotFoundError, ValidationError } from '@core/http/errors';
import { pipeline, type PipelineContext } from '@core/http/pipeline';
import { json } from '@core/http/responses';
import { csrf } from '@core/http/steps/csrf';
import { validate } from '@core/http/steps/validate';

export const prerender = false;

const authUser = requireAuth();
/**
 * Lo que se edita de un bloque: título, párrafos y foto. Ni el orden ni el estado (las páginas
 * necesitan todos sus bloques publicados para generarse).
 */
const input = validate(
  sectionUpdateSchema.pick({ title: true, paragraphs: true, image_id: true }).extend({
    paragraphs: z.array(paragraphSchema).max(30).optional(),
  }),
);

function idOf(ctx: PipelineContext): string {
  const id = ctx.astro?.params.id;
  if (!id) throw new NotFoundError();
  return id;
}

export const GET = pipeline(
  authUser,
  requireRole('read', 'content'),
)(async (ctx) => {
  const repo = protectRepository(sectionsRepository, authUser.get(ctx), 'content');
  const item = await repo.get(idOf(ctx));
  if (!item) throw new NotFoundError();
  return json({ item });
});

export const PATCH = pipeline(
  authUser,
  requireRole('update', 'content'),
  csrf(),
  input,
  auditStep(),
)(async (ctx) => {
  const principal = authUser.get(ctx);
  const id = idOf(ctx);
  const repo = protectRepository(sectionsRepository, principal, 'content');
  const current = await repo.get(id);
  if (!current) throw new NotFoundError();
  const patch = input.get(ctx);

  // Los párrafos con clave (p. ej., `instrumentos`) los busca la página: no se pueden quitar.
  if (patch.paragraphs) {
    const kept = new Set(patch.paragraphs.flatMap((p) => (p.key ? [p.key] : [])));
    if (current.paragraphs.some((p) => p.key && !kept.has(p.key))) {
      throw new ValidationError(['paragraphs']);
    }
  }
  // Un bloque con foto la necesita (la página la pinta): se cambia, no se quita.
  if (patch.image_id === null && current.image_id) throw new ValidationError(['image_id']);

  const item = await repo.update(id, patch);
  await contentChanged(ctx, {
    entity: 'sections',
    id,
    operation: 'update',
    userId: principal.userId,
  });
  return json({ item });
});
