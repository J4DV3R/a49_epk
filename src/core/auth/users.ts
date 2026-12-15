import { and, asc, eq, isNull, sql } from 'drizzle-orm';
import type { Database } from '@core/db/client';
import { sessions, users } from '@core/db/schema';
import type { Role } from '@core/domain/types';
import { ConflictError, NotFoundError } from '@core/http/errors';

/**
 * Gestión de cuentas activas del panel sin exponer nunca `password_hash` ni `totp_secret_enc`.
 * Garantiza que siempre exista al menos un administrador activo y permite volver a invitar un
 * correo eliminado (ADR-0002 §1.1, caso "2FA perdido").
 */
export interface PublicUser {
  id: string;
  email: string;
  name: string;
  role: Role;
  emailVerification: 'provisional' | 'verified';
  failedAttempts: number;
  lockedUntil: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const publicColumns = {
  id: users.id,
  email: users.email,
  name: users.name,
  role: users.role,
  emailVerification: users.email_verification,
  failedAttempts: users.failed_attempts,
  lockedUntil: users.locked_until,
  createdAt: users.created_at,
  updatedAt: users.updated_at,
};

export async function listActiveUsers(db: Database): Promise<PublicUser[]> {
  return db
    .select(publicColumns)
    .from(users)
    .where(isNull(users.deleted_at))
    .orderBy(asc(users.created_at));
}

export async function getActiveUser(db: Database, userId: string): Promise<PublicUser> {
  const [row] = await db
    .select(publicColumns)
    .from(users)
    .where(and(eq(users.id, userId), isNull(users.deleted_at)))
    .limit(1);
  if (!row) throw new NotFoundError();
  return row;
}

export async function countActiveAdmins(db: Database): Promise<number> {
  const [row] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(users)
    .where(and(eq(users.role, 'admin'), isNull(users.deleted_at)));
  return row?.count ?? 0;
}

const atLeastTwoAdmins = () =>
  sql`(select count(*)::int from users u where u.role = 'admin' and u.deleted_at is null) > 1`;

export async function updateUserRole(
  db: Database,
  userId: string,
  role: Role,
): Promise<PublicUser> {
  const current = await getActiveUser(db, userId);
  const demotingAdmin = current.role === 'admin' && role !== 'admin';
  const [updated] = await db
    .update(users)
    .set({ role })
    .where(
      and(
        eq(users.id, userId),
        isNull(users.deleted_at),
        ...(demotingAdmin ? [atLeastTwoAdmins()] : []),
      ),
    )
    .returning(publicColumns);
  if (!updated) {
    if (demotingAdmin) throw new ConflictError();
    throw new NotFoundError();
  }
  return updated;
}

/**
 * Baja lógica con anonimización del correo para permitir re-invitar la misma dirección en el
 * acto (ADR-0002 §1.1) y revocación inmediata de todas sus sesiones.
 */
export async function softDeleteUser(
  db: Database,
  userId: string,
  now: Date = new Date(),
): Promise<{ previousEmail: string; previousRole: Role }> {
  const current = await getActiveUser(db, userId);
  const deletingAdmin = current.role === 'admin';

  const [deleted] = await db
    .update(users)
    .set({
      deleted_at: now,
      email: `deleted.${userId}@deleted.invalid`,
      name: 'Usuario eliminado',
      failed_attempts: 0,
      locked_until: null,
    })
    .where(
      and(
        eq(users.id, userId),
        isNull(users.deleted_at),
        ...(deletingAdmin ? [atLeastTwoAdmins()] : []),
      ),
    )
    .returning({ id: users.id });

  if (!deleted) {
    if (deletingAdmin) throw new ConflictError();
    throw new NotFoundError();
  }

  await db
    .update(sessions)
    .set({ revoked_at: now })
    .where(and(eq(sessions.user_id, userId), isNull(sessions.revoked_at)));

  return { previousEmail: current.email, previousRole: current.role };
}
