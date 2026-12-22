import { eq, sql } from 'drizzle-orm';
import type { Database } from '@core/db/client';
import { users } from '@core/db/schema';

/**
 * Bloqueo progresivo ante intentos fallidos (WP4, RNF-06).
 * 1–4 fallos: sin bloqueo; 5: 1 min; 6: 5 min; 7: 15 min; 8: 30 min; 9+: 60 min.
 *
 * En el primer paso (correo y contraseña) el bloqueo no pasa de `LOGIN_MAX_LOCK_MS`: para fallar
 * ahí basta con saber el correo, y con una hora cualquiera podría dejar a otra persona fuera del
 * panel. El calendario completo queda para quien ya ha acertado la contraseña (2FA, borrar cuenta).
 */
const SCHEDULE_MS = [60_000, 300_000, 900_000, 1_800_000, 3_600_000] as const;

/** Bloqueo máximo por contraseñas incorrectas al entrar. */
export const LOGIN_MAX_LOCK_MS = 60_000;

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
  maxLockMs = Infinity,
): Promise<{ failedAttempts: number; lockedUntil: Date | null }> {
  const [afterIncrement] = await db
    .update(users)
    .set({ failed_attempts: sql`${users.failed_attempts} + 1` })
    .where(eq(users.id, userId))
    .returning({ failedAttempts: users.failed_attempts });
  const attempts = afterIncrement?.failedAttempts ?? 1;
  const durationMs = Math.min(lockoutDurationMs(attempts), maxLockMs);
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
