import { and, eq, isNull } from 'drizzle-orm';
import { auditStep, getAuthRuntime, limitAuthIp, requireAuth } from '@core/auth';
import { decryptSecret, hashToken } from '@core/auth/crypto';
import { checkAndRecordDevice, summarizeUserAgent } from '@core/auth/devices';
import { isLocked, recordFailedAttempt, resetFailedAttempts } from '@core/auth/lockout';
import { consumeRecoveryCode } from '@core/auth/recovery';
import { twoFactorSchema } from '@core/auth/schemas';
import { verifyTotpStep } from '@core/auth/totp';
import { users } from '@core/db/schema';
import { UnauthorizedError } from '@core/http/errors';
import { pipeline } from '@core/http/pipeline';
import { json } from '@core/http/responses';
import { recordAudit } from '@core/http/steps/audit';
import { csrf } from '@core/http/steps/csrf';
import { ipHashOf } from '@core/http/steps/rateLimit';
import { validate } from '@core/http/steps/validate';

export const prerender = false;

const authPending = requireAuth({ allowPending2fa: true });
const input = validate(twoFactorSchema);

/**
 * Segundo paso de acceso: exige sesión `pending_2fa`, verifica TOTP o código de recuperación,
 * rota id/token/CSRF al promover a `active` y detecta dispositivos nuevos (90 días).
 */
export const POST = pipeline(
  limitAuthIp('auth-2fa', 10, 900),
  authPending,
  csrf(),
  input,
  auditStep(),
)(async (ctx) => {
  const principal = authPending.get(ctx);
  if (principal.state !== 'pending_2fa' || !principal.sessionId) {
    throw new UnauthorizedError();
  }

  const { code, recovery = false } = input.get(ctx);
  const runtime = getAuthRuntime();
  const db = runtime.db();

  const [user] = await db
    .select()
    .from(users)
    .where(and(eq(users.id, principal.userId), isNull(users.deleted_at)))
    .limit(1);

  const ipHash = ipHashOf(ctx, runtime.ipHasher);
  const recordFailure = (userId: string | null, reason: string) =>
    runtime.auditSink
      .record({
        user_id: userId,
        action: 'auth.2fa_failed',
        entity: 'sessions',
        entity_id: principal.sessionId ?? null,
        diff: { reason, recovery },
        ip_hash: ipHash,
        at: ctx.now,
      })
      .catch(() => undefined);

  if (!user || isLocked(user, ctx.now)) {
    await recordFailure(user?.id ?? null, user ? 'locked' : 'missing_user');
    throw new UnauthorizedError();
  }

  let verified = false;
  let replayRejected = false;
  if (recovery) {
    verified = await consumeRecoveryCode(db, user.id, code, ctx.now);
  } else {
    const step = verifyTotpStep(
      decryptSecret(user.totp_secret_enc, runtime.encryptionKey()),
      code,
      ctx.now,
    );
    if (step !== null) {
      const replay = await runtime
        .rateLimitStore()
        .hit('totp-used', hashToken(`${user.id}:${step}`), 120_000, ctx.now);
      if (replay.count === 1) verified = true;
      else replayRejected = true;
    }
  }

  if (!verified) {
    await recordFailedAttempt(db, user.id, ctx.now);
    await recordFailure(
      user.id,
      replayRejected ? 'totp_reused' : recovery ? 'invalid_recovery' : 'invalid_totp',
    );
    throw new UnauthorizedError();
  }

  await resetFailedAttempts(db, user.id);

  const uaSummary = summarizeUserAgent(ctx.request.headers.get('user-agent'));
  const promoted = await runtime.sessions.promoteToActive(
    principal.sessionId,
    { uaSummary, ipHash },
    ctx.now,
  );

  const device = await checkAndRecordDevice(db, user.id, uaSummary, ctx.now);
  if (device.isNew) {
    await runtime.eventBus().emit('auth.new_device', {
      userId: user.id,
      email: user.email,
      uaSummary: device.uaSummary,
      ipHash,
      at: ctx.now,
    });
  }

  recordAudit(ctx, {
    action: 'auth.login',
    entity: 'sessions',
    entity_id: promoted.id,
    diff: { recovery },
  });

  return json(
    {
      ok: true,
      csrf_token: promoted.csrfToken,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
      },
    },
    {
      status: 200,
      headers: { 'Set-Cookie': promoted.cookie },
    },
  );
});
