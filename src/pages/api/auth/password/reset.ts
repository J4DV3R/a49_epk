import { auditStep, getAuthRuntime, limitAuthIp } from '@core/auth';
import { consumePasswordReset } from '@core/auth/recovery';
import { passwordResetSchema } from '@core/auth/schemas';
import { buildClearSessionCookie } from '@core/auth/sessions';
import { pipeline } from '@core/http/pipeline';
import { json } from '@core/http/responses';
import { recordAudit } from '@core/http/steps/audit';
import { csrf } from '@core/http/steps/csrf';
import { ipHashOf } from '@core/http/steps/rateLimit';
import { validate } from '@core/http/steps/validate';

export const prerender = false;

const input = validate(passwordResetSchema);

/**
 * Consume un enlace de restablecimiento asistido por admin (30 min, un solo uso), actualiza la
 * contraseña y cierra todas las sesiones previas de esa cuenta (ADR-0002 §1.1).
 */
export const POST = pipeline(
  limitAuthIp('auth-reset', 10, 900),
  csrf({ token: false }),
  input,
  auditStep(),
)(async (ctx) => {
  const { token, password } = input.get(ctx);
  const runtime = getAuthRuntime();
  const ipHash = ipHashOf(ctx, runtime.ipHasher);

  const resetUser = await consumePasswordReset(
    runtime.db(),
    { token, newPassword: password },
    { now: ctx.now, checkPwned: runtime.checkPwned },
  );

  await runtime.eventBus().emit('auth.password_changed', {
    userId: resetUser.userId,
    email: resetUser.email,
    reason: 'admin_reset',
    ipHash,
    at: ctx.now,
  });

  recordAudit(ctx, {
    action: 'auth.password_reset',
    entity: 'users',
    entity_id: resetUser.userId,
  });

  return json(
    { ok: true },
    {
      status: 200,
      headers: { 'Set-Cookie': buildClearSessionCookie() },
    },
  );
});
