import { and, eq, isNull } from 'drizzle-orm';
import { auditStep, getAuthRuntime, limitAuthIp } from '@core/auth';
import { summarizeUserAgent } from '@core/auth/devices';
import { normalizeEmail } from '@core/auth/invitations';
import { isLocked, LOGIN_MAX_FAILURES, recordFailedAttempt } from '@core/auth/lockout';
import { verifyDummyPassword, verifyPassword } from '@core/auth/passwords';
import { loginSchema } from '@core/auth/schemas';
import { users } from '@core/db/schema';
import { UnauthorizedError } from '@core/http/errors';
import { pipeline } from '@core/http/pipeline';
import { json } from '@core/http/responses';
import { csrf } from '@core/http/steps/csrf';
import { ipHashOf } from '@core/http/steps/rateLimit';
import { validate } from '@core/http/steps/validate';

export const prerender = false;

const input = validate(loginSchema);

/**
 * Primer paso de acceso: valida correo + contraseña y emite una sesión `pending_2fa` (10 min).
 * Nunca revela si el correo existe ni si la cuenta está bloqueada (respuestas genéricas 401).
 */
export const POST = pipeline(
  limitAuthIp('auth-login', 10, 900),
  csrf({ token: false }),
  input,
  auditStep(),
)(async (ctx) => {
  const { email, password } = input.get(ctx);
  const runtime = getAuthRuntime();
  const db = runtime.db();

  const [user] = await db
    .select()
    .from(users)
    .where(and(eq(users.email, normalizeEmail(email)), isNull(users.deleted_at)))
    .limit(1);

  const recordFailure = (userId: string | null, reason: string) =>
    runtime.auditSink
      .record({
        user_id: userId,
        action: 'auth.login_failed',
        entity: 'sessions',
        entity_id: null,
        diff: { reason },
        ip_hash: ipHashOf(ctx, runtime.ipHasher),
        at: ctx.now,
      })
      .catch(() => undefined);

  if (!user) {
    await verifyDummyPassword(password);
    await recordFailure(null, 'missing_user');
    throw new UnauthorizedError();
  }

  if (isLocked(user, ctx.now)) {
    await verifyDummyPassword(password);
    await recordFailure(user.id, 'locked');
    throw new UnauthorizedError();
  }

  const valid = await verifyPassword(user.password_hash, password);
  if (!valid) {
    await recordFailedAttempt(db, user.id, ctx.now, LOGIN_MAX_FAILURES);
    await recordFailure(user.id, 'invalid_password');
    throw new UnauthorizedError();
  }

  const uaSummary = summarizeUserAgent(ctx.request.headers.get('user-agent'));
  const ipHash = ipHashOf(ctx, runtime.ipHasher);
  const created = await runtime.sessions.createPending2fa(user.id, { uaSummary, ipHash }, ctx.now);

  return json(
    {
      ok: true,
      requires_2fa: true,
      csrf_token: created.csrfToken,
    },
    {
      status: 200,
      headers: { 'Set-Cookie': created.cookie },
    },
  );
});
