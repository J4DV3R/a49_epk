import { auditStep, getAuthRuntime, requireAuth, requireRole } from '@core/auth';
import { createInvitation } from '@core/auth/invitations';
import { inviteUserSchema } from '@core/auth/schemas';
import { listActiveUsers } from '@core/auth/users';
import { pipeline } from '@core/http/pipeline';
import { json } from '@core/http/responses';
import { recordAudit } from '@core/http/steps/audit';
import { csrf } from '@core/http/steps/csrf';
import { validate } from '@core/http/steps/validate';

export const prerender = false;

const authUser = requireAuth();
const input = validate(inviteUserSchema);

/** Gestión de usuarios del panel (solo admin, ADR-0002 §2.2). */
export const GET = pipeline(
  authUser,
  requireRole('read', 'users'),
)(async () => {
  const users = await listActiveUsers(getAuthRuntime().db());
  return json({ users });
});

/** Crea una invitación de un solo uso (48 h) y devuelve el enlace para entregar en mano. */
export const POST = pipeline(
  authUser,
  requireRole('create', 'users'),
  csrf(),
  input,
  auditStep(),
)(async (ctx) => {
  const principal = authUser.get(ctx);
  const { email, name, role } = input.get(ctx);
  const created = await createInvitation(
    getAuthRuntime().db(),
    { email, name, role, invitedBy: principal.userId },
    ctx.now,
  );

  recordAudit(ctx, {
    action: 'users.invited',
    entity: 'invitations',
    entity_id: created.id,
    diff: { email: created.email, role: created.role },
  });

  return json(
    {
      invitation: {
        id: created.id,
        email: created.email,
        name: created.name,
        role: created.role,
        expiresAt: created.expiresAt.toISOString(),
        acceptPath: created.acceptPath,
        invite_url: new URL(created.acceptPath, ctx.url.origin).toString(),
      },
    },
    { status: 201 },
  );
});
