import { requireAuth, requireRole } from '@core/auth';
import { protectRepository } from '@core/auth/rbac';
import { sectionsRepository } from '@core/content/sectionsRepository';
import { pipeline } from '@core/http/pipeline';
import { json } from '@core/http/responses';

export const prerender = false;

const authUser = requireAuth();

/** Bloques de texto de las páginas, en el orden de la web. */
export const GET = pipeline(
  authUser,
  requireRole('read', 'content'),
)(async (ctx) => {
  const repo = protectRepository(sectionsRepository, authUser.get(ctx), 'content');
  const items = await repo.list();
  return json({ items: items.sort((a, b) => a.sort_order - b.sort_order) });
});
