import { auditStep, getAuthRuntime, requireAuth, requireRole } from '@core/auth';
import { protectRepository } from '@core/auth/rbac';
import { NotFoundError } from '@core/http/errors';
import { pipeline, type PipelineContext } from '@core/http/pipeline';
import { json } from '@core/http/responses';
import { recordAudit } from '@core/http/steps/audit';
import { csrf } from '@core/http/steps/csrf';
import { registry } from '@modules/index';

export const prerender = false;

const authUser = requireAuth();

function moduleKeyOf(ctx: PipelineContext): string {
  const key = ctx.astro?.params.module;
  if (!key) throw new NotFoundError();
  return key;
}

function resourceOf(key: string): string {
  return key === 'newsletter' || key === 'subscribers' ? key : 'content';
}

/** Lista los registros de un módulo registrado (panel). */
export const GET = pipeline(
  authUser,
  requireRole('read', (ctx) => resourceOf(moduleKeyOf(ctx))),
)(async (ctx) => {
  const key = moduleKeyOf(ctx);
  const mod = registry.get(key);
  if (!mod) throw new NotFoundError();
  const repo = protectRepository(mod.repository, authUser.get(ctx), resourceOf(key));
  const items = await repo.list();
  return json({ items });
});

/** Crea un registro nuevo en un módulo registrado, validado por el repositorio. */
export const POST = pipeline(
  authUser,
  requireRole('create', (ctx) => resourceOf(moduleKeyOf(ctx))),
  csrf(),
  auditStep(),
)(async (ctx) => {
  const key = moduleKeyOf(ctx);
  const mod = registry.get(key);
  if (!mod) throw new NotFoundError();
  const principal = authUser.get(ctx);
  const repo = protectRepository(mod.repository, principal, resourceOf(key));
  const body = (await ctx.body()) as Record<string, unknown> | undefined;
  const item = (await repo.create(body as never)) as { id?: string };
  const id = typeof item?.id === 'string' ? item.id : null;

  await getAuthRuntime()
    .eventBus()
    .emit('content.saved', {
      entity: key,
      id: id ?? '',
      operation: 'create',
      userId: principal.userId,
    });

  recordAudit(ctx, {
    action: 'content.created',
    entity: key,
    entity_id: id,
  });

  return json({ item }, { status: 201 });
});
