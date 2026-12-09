import { randomBytes } from 'node:crypto';
import { and, eq, gt, isNull } from 'drizzle-orm';
import type { Database } from '@core/db/client';
import { passwordResets, recoveryCodes, sessions, users } from '@core/db/schema';
import { BadRequestError, NotFoundError } from '@core/http/errors';
import { generateToken, hashToken } from './crypto';
import { assertStrongPassword, hashPassword, type PasswordValidationOptions } from './passwords';

/**
 * Recuperación de acceso sin correo (ADR-0002 §1.1 y §2.1):
 * - 10 códigos de recuperación de un solo uso por cuenta (`XXXX-XXXX-XXXX-XXXX`).
 * - Restablecimiento asistido por un admin: enlace de un solo uso válido 30 minutos que, al
 *   usarse, cierra todas las sesiones de esa cuenta.
 */
export const RECOVERY_CODE_COUNT = 10;
export const PASSWORD_RESET_TTL_MS = 30 * 60 * 1000;

export function generateRecoveryCodes(): string[] {
  const codes: string[] = [];
  for (let i = 0; i < RECOVERY_CODE_COUNT; i++) {
    const hex = randomBytes(8).toString('hex').toUpperCase();
    codes.push(`${hex.slice(0, 4)}-${hex.slice(4, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}`);
  }
  return codes;
}

export function normalizeRecoveryCode(input: string): string {
  return input
    .replace(/[\s-]+/g, '')
    .toUpperCase()
    .trim();
}

export async function storeRecoveryCodes(
  db: Database,
  userId: string,
  codes: readonly string[],
): Promise<void> {
  await db.delete(recoveryCodes).where(eq(recoveryCodes.user_id, userId));
  if (codes.length === 0) return;
  await db.insert(recoveryCodes).values(
    codes.map((code) => ({
      user_id: userId,
      code_hash: hashToken(normalizeRecoveryCode(code)),
    })),
  );
}

/** Valida y consume de forma atómica un código de recuperación. */
export async function consumeRecoveryCode(
  db: Database,
  userId: string,
  code: string,
  now: Date = new Date(),
): Promise<boolean> {
  const normalized = normalizeRecoveryCode(code);
  if (!/^[0-9A-F]{16}$/.test(normalized)) return false;
  const codeHash = hashToken(normalized);
  const consumed = await db
    .update(recoveryCodes)
    .set({ used_at: now })
    .where(
      and(
        eq(recoveryCodes.user_id, userId),
        eq(recoveryCodes.code_hash, codeHash),
        isNull(recoveryCodes.used_at),
      ),
    )
    .returning({ id: recoveryCodes.id });
  return consumed.length > 0;
}

export interface CreatedPasswordReset {
  id: string;
  userId: string;
  token: string;
  resetPath: string;
  expiresAt: Date;
}

export async function createPasswordReset(
  db: Database,
  { userId, createdBy }: { userId: string; createdBy: string | null },
  now: Date = new Date(),
): Promise<CreatedPasswordReset> {
  const [user] = await db
    .select({ id: users.id, deletedAt: users.deleted_at })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  if (!user || user.deletedAt !== null) throw new NotFoundError();

  const token = generateToken(32);
  const expiresAt = new Date(now.getTime() + PASSWORD_RESET_TTL_MS);
  const [row] = await db
    .insert(passwordResets)
    .values({
      user_id: userId,
      token_hash: hashToken(token),
      created_by: createdBy,
      expires_at: expiresAt,
    })
    .returning({ id: passwordResets.id });
  if (!row) throw new Error('No se pudo crear el enlace de restablecimiento');

  return {
    id: row.id,
    userId,
    token,
    resetPath: `/admin/restablecer?token=${encodeURIComponent(token)}`,
    expiresAt,
  };
}

export interface PendingPasswordReset {
  id: string;
  userId: string;
  email: string;
  name: string;
  expiresAt: Date;
}

export async function peekPasswordReset(
  db: Database,
  rawToken: string,
  now: Date = new Date(),
): Promise<PendingPasswordReset | null> {
  if (!rawToken) return null;
  const rows = await db
    .select({
      id: passwordResets.id,
      userId: passwordResets.user_id,
      expiresAt: passwordResets.expires_at,
      email: users.email,
      name: users.name,
      deletedAt: users.deleted_at,
    })
    .from(passwordResets)
    .innerJoin(users, eq(passwordResets.user_id, users.id))
    .where(
      and(
        eq(passwordResets.token_hash, hashToken(rawToken)),
        isNull(passwordResets.used_at),
        gt(passwordResets.expires_at, now),
      ),
    )
    .limit(1);
  const row = rows[0];
  if (!row || row.deletedAt !== null) return null;
  return {
    id: row.id,
    userId: row.userId,
    email: row.email,
    name: row.name,
    expiresAt: row.expiresAt,
  };
}

export async function consumePasswordReset(
  db: Database,
  { token, newPassword }: { token: string; newPassword: string },
  options: { now?: Date } & PasswordValidationOptions = {},
): Promise<{ userId: string; email: string; name: string }> {
  const now = options.now ?? new Date();
  await assertStrongPassword(newPassword, options);

  const consumed = await db
    .update(passwordResets)
    .set({ used_at: now })
    .where(
      and(
        eq(passwordResets.token_hash, hashToken(token)),
        isNull(passwordResets.used_at),
        gt(passwordResets.expires_at, now),
      ),
    )
    .returning({ userId: passwordResets.user_id });

  const reset = consumed[0];
  if (!reset) throw new BadRequestError('invalid_token');

  const passwordHash = await hashPassword(newPassword);
  const [updatedUser] = await db
    .update(users)
    .set({
      password_hash: passwordHash,
      failed_attempts: 0,
      locked_until: null,
    })
    .where(and(eq(users.id, reset.userId), isNull(users.deleted_at)))
    .returning({ userId: users.id, email: users.email, name: users.name });

  if (!updatedUser) throw new BadRequestError('invalid_token');

  // Al usar el enlace de restablecimiento asistido se cierran todas las sesiones (ADR-0002 §1.1).
  await db
    .update(sessions)
    .set({ revoked_at: now })
    .where(and(eq(sessions.user_id, reset.userId), isNull(sessions.revoked_at)));

  return updatedUser;
}
