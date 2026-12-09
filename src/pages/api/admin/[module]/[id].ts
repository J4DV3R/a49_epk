import { auditStep, getAuthRuntime, requireAuth, requireRole } from '@core/auth';
import { protectRepository } from '@core/auth/rbac';
import { NotFoundError } from '@core/http/errors';
import { pipeline, type PipelineContext } from '@core/http/pipeline';
import { json, noContent } from '@core/http/responses';
import { recordAudit } from '@core/http/steps/audit';
import { csrf } from '@core/http/steps/csrf';
import { registry } from '@modules/index';

export const prerender = false;

const authUser = requireAuth();

function paramsOf(ctx: PipelineContext): { key: string; id: string } {
  const key = ctx.astro?.params.module;
  const id = ctx.astro?.params.id;
  if (!key || !id) throw new NotFoundError();
  return { key, id };
}

function resourceOf(key: string): string {
  return key === 'newsletter' || key === 'subscribers' ? key : 'content';
}

export const GET = pipeline(
  authUser,
  requireRole('read', (ctx) => resourceOf(paramsOf(ctx).key)),
)(async (ctx) => {
  const { key, id } = paramsOf(ctx);
  const mod = registry.get(key);
  if (!mod) throw new NotFoundError();
  const repo = protectRepository(mod.repository, authUser.get(ctx), resourceOf(key));
  const item = await repo.get(id);
  if (!item) throw new NotFoundError();
  return json({ item });
});

export const PATCH = pipeline(
  authUser,
  requireRole('update', (ctx) => resourceOf(paramsOf(ctx).key)),
  csrf(),
  auditStep(),
)(async (ctx) => {
  const { key, id } = paramsOf(ctx);
  const mod = registry.get(key);
  if (!mod) throw new NotFoundError();
  const principal = authUser.get(ctx);
  const repo = protectRepository(mod.repository, principal, resourceOf(key));
  const body = (await ctx.body()) as Record<string, unknown> | undefined;
  const item = await repo.update(id, (body ?? {}) as never);

  await getAuthRuntime().eventBus().emit('content.saved', {
    entity: key,
    id,
    operation: 'update',
    userId: principal.userId,
  });

  recordAudit(ctx, {
    action: 'content.updated',
    entity: key,
    entity_id: id,
  });

  return json({ item });
});

export const DELETE = pipeline(
  authUser,
  requireRole('delete', (ctx) => resourceOf(paramsOf(ctx).key)),
  csrf(),
  auditStep(),
)(async (ctx) => {
  const { key, id } = paramsOf(ctx);
  const mod = registry.get(key);
  if (!mod) throw new NotFoundError();
  const principal = authUser.get(ctx);
  const repo = protectRepository(mod.repository, principal, resourceOf(key));
  await repo.delete(id);

  await getAuthRuntime().eventBus().emit('content.deleted', {
    entity: key,
    id,
    userId: principal.userId,
  });

  recordAudit(ctx, {
    action: 'content.deleted',
    entity: key,
    entity_id: id,
  });

  return noContent();
});
