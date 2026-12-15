import { and, eq, gt, isNull } from 'drizzle-orm';
import type { Database } from '@core/db/client';
import { invitations, knownDevices, users, type UserRow } from '@core/db/schema';
import type { Role } from '@core/domain/types';
import { BadRequestError, ConflictError } from '@core/http/errors';
import { encryptSecret, generateToken, hashToken } from './crypto';
import { assertStrongPassword, hashPassword, type PasswordValidationOptions } from './passwords';
import { generateRecoveryCodes, storeRecoveryCodes } from './recovery';
import { verifyTotpCode } from './totp';

/**
 * Invitaciones de un solo uso (48 h, ADR-0002 §1.1):
 * - El enlace se entrega en mano (`invite_url`).
 * - Abrir/aceptar deja `email_verification = 'provisional'` hasta que haya dominio propio.
 * - Exige contraseña fuerte y verificación de un código TOTP antes de quemar la invitación.
 */
export const INVITATION_TTL_MS = 48 * 60 * 60 * 1000;

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export interface CreatedInvitation {
  id: string;
  email: string;
  name: string;
  role: Role;
  token: string;
  acceptPath: string;
  expiresAt: Date;
}

export async function createInvitation(
  db: Database,
  {
    email,
    name,
    role,
    invitedBy,
  }: { email: string; name: string; role: Role; invitedBy: string | null },
  now: Date = new Date(),
): Promise<CreatedInvitation> {
  const normalized = normalizeEmail(email);
  const existing = await db
    .select({ id: users.id })
    .from(users)
    .where(and(eq(users.email, normalized), isNull(users.deleted_at)))
    .limit(1);
  if (existing.length > 0) throw new ConflictError();

  const token = generateToken(32);
  const expiresAt = new Date(now.getTime() + INVITATION_TTL_MS);
  const trimmedName = name.trim();

  const [row] = await db
    .insert(invitations)
    .values({
      email: normalized,
      name: trimmedName,
      role,
      token_hash: hashToken(token),
      invited_by: invitedBy,
      expires_at: expiresAt,
    })
    .returning({ id: invitations.id });
  if (!row) throw new Error('No se pudo crear la invitación');

  return {
    id: row.id,
    email: normalized,
    name: trimmedName,
    role,
    token,
    acceptPath: `/admin/invitacion?token=${encodeURIComponent(token)}`,
    expiresAt,
  };
}

export interface PendingInvitation {
  id: string;
  email: string;
  name: string;
  role: Role;
  expiresAt: Date;
}

export async function peekInvitation(
  db: Database,
  rawToken: string,
  now: Date = new Date(),
): Promise<PendingInvitation | null> {
  if (!rawToken) return null;
  const rows = await db
    .select({
      id: invitations.id,
      email: invitations.email,
      name: invitations.name,
      role: invitations.role,
      expiresAt: invitations.expires_at,
    })
    .from(invitations)
    .where(
      and(
        eq(invitations.token_hash, hashToken(rawToken)),
        isNull(invitations.used_at),
        gt(invitations.expires_at, now),
      ),
    )
    .limit(1);
  return rows[0] ?? null;
}

export interface AcceptInvitationInput {
  token: string;
  password: string;
  totpSecretBase32: string;
  totpCode: string;
}

export interface AcceptInvitationOptions extends PasswordValidationOptions {
  encryptionKey: Buffer;
  uaSummary: string;
  now?: Date;
}

export async function acceptInvitation(
  db: Database,
  { token, password, totpSecretBase32, totpCode }: AcceptInvitationInput,
  { encryptionKey, uaSummary, now = new Date(), ...passwordOptions }: AcceptInvitationOptions,
): Promise<{ user: UserRow; recoveryCodes: string[] }> {
  await assertStrongPassword(password, passwordOptions);
  if (!verifyTotpCode(totpSecretBase32, totpCode, now)) {
    throw new BadRequestError('invalid_totp');
  }

  const pending = await peekInvitation(db, token, now);
  if (!pending) throw new BadRequestError('invalid_token');

  const existing = await db
    .select({ id: users.id })
    .from(users)
    .where(and(eq(users.email, pending.email), isNull(users.deleted_at)))
    .limit(1);
  if (existing.length > 0) throw new ConflictError();

  const passwordHash = await hashPassword(password);
  const encryptedTotp = encryptSecret(totpSecretBase32, encryptionKey);

  const consumed = await db
    .update(invitations)
    .set({ used_at: now })
    .where(
      and(
        eq(invitations.id, pending.id),
        isNull(invitations.used_at),
        gt(invitations.expires_at, now),
      ),
    )
    .returning();

  const invite = consumed[0];
  if (!invite) throw new BadRequestError('invalid_token');

  try {
    const [created] = await db
      .insert(users)
      .values({
        email: invite.email,
        name: invite.name,
        role: invite.role,
        password_hash: passwordHash,
        totp_secret_enc: encryptedTotp,
        email_verification: 'provisional',
      })
      .returning();
    if (!created) throw new Error('No se pudo crear el usuario');

    const codes = generateRecoveryCodes();
    await storeRecoveryCodes(db, created.id, codes);

    await db
      .insert(knownDevices)
      .values({
        user_id: created.id,
        ua_summary: uaSummary,
        last_seen_at: now,
      })
      .onConflictDoUpdate({
        target: [knownDevices.user_id, knownDevices.ua_summary],
        set: { last_seen_at: now },
      });

    return { user: created, recoveryCodes: codes };
  } catch (error) {
    await db
      .update(invitations)
      .set({ used_at: null })
      .where(eq(invitations.id, invite.id))
      .catch(() => undefined);
    throw error;
  }
}
