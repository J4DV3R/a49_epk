import { eq, sql } from 'drizzle-orm';
import type { Database } from '@core/db/client';
import { users } from '@core/db/schema';

/**
 * Bloqueo progresivo ante intentos fallidos (WP4, RNF-06).
 * 1–4 fallos: sin bloqueo; 5: 1 min; 6: 5 min; 7: 15 min; 8: 30 min; 9+: 60 min.
 *
 * En el primer paso (correo y contraseña) los fallos cuentan como mucho hasta `LOGIN_MAX_FAILURES`
 * (1 min): para fallar ahí basta con saber el correo, y con más cualquiera podría dejar a otra
 * persona fuera del panel una hora, o a un solo error de estarlo en el 2FA. El calendario completo
 * queda para los fallos de quien ya ha acertado la contraseña (2FA, borrar cuenta).
 */
const SCHEDULE_MS = [60_000, 300_000, 900_000, 1_800_000, 3_600_000] as const;

/** Hasta dónde suben el contador las contraseñas incorrectas al entrar. */
export const LOGIN_MAX_FAILURES = 5;

export function lockoutDurationMs(failedAttempts: number): number {
  if (failedAttempts < 5) return 0;
  const index = Math.min(failedAttempts - 5, SCHEDULE_MS.length - 1);
  return SCHEDULE_MS[index] ?? 3_600_000;
}

export function isLocked(user: { locked_until: Date | null }, now: Date = new Date()): boolean {
  return user.locked_until !== null && user.locked_until.getTime() > now.getTime();
}

export async function recordFailedAttempt(
  db: Database,
  userId: string,
  now: Date = new Date(),
  maxFailures?: number,
): Promise<{ failedAttempts: number; lockedUntil: Date | null }> {
  const [afterIncrement] = await db
    .update(users)
    .set({
      failed_attempts:
        maxFailures === undefined
          ? sql`${users.failed_attempts} + 1`
          : // Si el 2FA ya lo había subido más, se queda como estaba.
            sql`greatest(${users.failed_attempts}, least(${users.failed_attempts} + 1, ${maxFailures}::int))`,
    })
    .where(eq(users.id, userId))
    .returning({ failedAttempts: users.failed_attempts });
  const attempts = afterIncrement?.failedAttempts ?? 1;
  const durationMs = lockoutDurationMs(Math.min(attempts, maxFailures ?? attempts));
  const lockedUntil = durationMs > 0 ? new Date(now.getTime() + durationMs) : null;
  if (lockedUntil) {
    await db.update(users).set({ locked_until: lockedUntil }).where(eq(users.id, userId));
  }
  return { failedAttempts: attempts, lockedUntil };
}

export async function resetFailedAttempts(db: Database, userId: string): Promise<void> {
  await db
    .update(users)
    .set({ failed_attempts: 0, locked_until: null })
    .where(eq(users.id, userId));
}
