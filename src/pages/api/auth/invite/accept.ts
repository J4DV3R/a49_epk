import { auditStep, getAuthRuntime, limitAuthIp } from '@core/auth';
import { summarizeUserAgent } from '@core/auth/devices';
import { acceptInviteSchema } from '@core/auth/schemas';
import { acceptInvitation } from '@core/auth/invitations';
import { pipeline } from '@core/http/pipeline';
import { json } from '@core/http/responses';
import { recordAudit } from '@core/http/steps/audit';
import { principalSlot } from '@core/http/steps/auth';
import { csrf } from '@core/http/steps/csrf';
import { ipHashOf } from '@core/http/steps/rateLimit';
import { validate } from '@core/http/steps/validate';

export const prerender = false;

const input = validate(acceptInviteSchema);

/**
 * Acepta una invitación de un solo uso (48 h), fija contraseña + 2FA TOTP, deja la
 * verificación de correo en `provisional`, devuelve los 10 códigos de recuperación una única
 * vez y abre sesión activa.
 */
export const POST = pipeline(
  limitAuthIp('auth-invite', 10, 900),
  csrf({ token: false }),
  input,
  auditStep(),
)(async (ctx) => {
  const { token, password, totpSecret, totpCode } = input.get(ctx);
  const runtime = getAuthRuntime();
  const uaSummary = summarizeUserAgent(ctx.request.headers.get('user-agent'));
  const ipHash = ipHashOf(ctx, runtime.ipHasher);

  const { user, recoveryCodes } = await acceptInvitation(
    runtime.db(),
    {
      token,
      password,
      totpSecretBase32: totpSecret,
      totpCode,
    },
    {
      encryptionKey: runtime.encryptionKey(),
      uaSummary,
      now: ctx.now,
      checkPwned: runtime.checkPwned,
    },
  );

  const session = await runtime.sessions.createActive(user.id, { uaSummary, ipHash }, ctx.now);
  principalSlot.set(ctx, {
    userId: user.id,
    role: user.role,
    sessionId: session.id,
    state: 'active',
    csrfToken: session.csrfToken,
  });
  recordAudit(ctx, {
    action: 'auth.invite_accepted',
    entity: 'users',
    entity_id: user.id,
    diff: { role: user.role, emailVerification: user.email_verification },
  });

  return json(
    {
      ok: true,
      csrf_token: session.csrfToken,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        emailVerification: user.email_verification,
      },
      recovery_codes: recoveryCodes,
    },
    {
      status: 201,
      headers: { 'Set-Cookie': session.cookie },
    },
  );
});
