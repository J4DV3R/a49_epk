import { createHash } from 'node:crypto';
import { and, eq, inArray, isNotNull, lt, or } from 'drizzle-orm';
import type { Database } from '../db';
import { sanitizeErrorForLog } from '../http/responses';
import {
  altchaUsed,
  auditLog,
  invitations,
  knownDevices,
  passwordResets,
  rateLimits,
  sessions,
  subscribers,
  uploads,
  users,
} from '../db/schema';

/**
 * Estrategias de retención y purga diaria (Strategy, ADR-0002 §2.1, WP8).
 * Cada tabla con datos temporales o personales aplica su plazo exacto sin guardar más tiempo
 * del necesario. La lista de supresión y la baja de usuarios se limpian sin conservar correos.
 */

const DAY_MS = 24 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;

export const RETENTION = {
  pendingSubscriberDays: 7,
  auditLogDays: 365,
  expiredSessionDays: 30,
  knownDeviceDays: 90,
  rateLimitHours: 24,
  altchaUsedHours: 24,
  abandonedUploadHours: 4,
  invitationDays: 30,
  passwordResetDays: 30,
  deletedUserDays: 30,
} as const;

export interface PurgeResult {
  name: string;
  deleted: number;
  failed?: boolean;
}

export interface PurgeStrategy {
  readonly name: string;
  purge(db: Database, now: Date): Promise<number>;
}

const daysAgo = (now: Date, days: number) => new Date(now.getTime() - days * DAY_MS);
const hoursAgo = (now: Date, hours: number) => new Date(now.getTime() - hours * HOUR_MS);

export function pseudonymForDeletedUser(userId: string): string {
  const digest = createHash('sha256').update(`deleted:${userId}`).digest('hex').slice(0, 12);
  return `deleted-${digest}`;
}

export const pendingSubscribersPurge: PurgeStrategy = {
  name: 'pending_subscribers',
  async purge(db, now) {
    const cutoff = daysAgo(now, RETENTION.pendingSubscriberDays);
    const rows = await db
      .delete(subscribers)
      .where(
        and(
          eq(subscribers.status, 'pending'),
          or(lt(subscribers.created_at, cutoff), lt(subscribers.confirm_expires_at, now)),
        ),
      )
      .returning({ id: subscribers.id });
    return rows.length;
  },
};

export const auditLogPurge: PurgeStrategy = {
  name: 'audit_log',
  async purge(db, now) {
    const cutoff = daysAgo(now, RETENTION.auditLogDays);
    const rows = await db
      .delete(auditLog)
      .where(lt(auditLog.created_at, cutoff))
      .returning({ id: auditLog.id });
    return rows.length;
  },
};

export const sessionsPurge: PurgeStrategy = {
  name: 'sessions',
  async purge(db, now) {
    const cutoff = daysAgo(now, RETENTION.expiredSessionDays);
    const rows = await db
      .delete(sessions)
      .where(
        or(
          lt(sessions.expires_at, cutoff),
          and(isNotNull(sessions.revoked_at), lt(sessions.revoked_at, cutoff)),
          and(eq(sessions.state, 'pending_2fa'), lt(sessions.expires_at, now)),
        ),
      )
      .returning({ id: sessions.id });
    return rows.length;
  },
};

export const knownDevicesPurge: PurgeStrategy = {
  name: 'known_devices',
  async purge(db, now) {
    const cutoff = daysAgo(now, RETENTION.knownDeviceDays);
    const rows = await db
      .delete(knownDevices)
      .where(lt(knownDevices.last_seen_at, cutoff))
      .returning({ id: knownDevices.id });
    return rows.length;
  },
};

export const rateLimitsPurge: PurgeStrategy = {
  name: 'rate_limits',
  async purge(db, now) {
    const cutoff = hoursAgo(now, RETENTION.rateLimitHours);
    const rows = await db
      .delete(rateLimits)
      .where(lt(rateLimits.window_start, cutoff))
      .returning({ bucket: rateLimits.bucket });
    return rows.length;
  },
};

export const altchaUsedPurge: PurgeStrategy = {
  name: 'altcha_used',
  async purge(db, now) {
    const cutoff = hoursAgo(now, RETENTION.altchaUsedHours);
    const rows = await db
      .delete(altchaUsed)
      .where(or(lt(altchaUsed.expires_at, now), lt(altchaUsed.created_at, cutoff)))
      .returning({ id: altchaUsed.id });
    return rows.length;
  },
};

export const invitationsPurge: PurgeStrategy = {
  name: 'invitations',
  async purge(db, now) {
    const cutoff = daysAgo(now, RETENTION.invitationDays);
    const rows = await db
      .delete(invitations)
      .where(lt(invitations.expires_at, cutoff))
      .returning({ id: invitations.id });
    return rows.length;
  },
};

export const passwordResetsPurge: PurgeStrategy = {
  name: 'password_resets',
  async purge(db, now) {
    const cutoff = daysAgo(now, RETENTION.passwordResetDays);
    const rows = await db
      .delete(passwordResets)
      .where(lt(passwordResets.expires_at, cutoff))
      .returning({ id: passwordResets.id });
    return rows.length;
  },
};

export const deletedUsersPurge: PurgeStrategy = {
  name: 'deleted_users',
  async purge(db, now) {
    const cutoff = daysAgo(now, RETENTION.deletedUserDays);
    const stale = await db
      .select({ id: users.id })
      .from(users)
      .where(and(isNotNull(users.deleted_at), lt(users.deleted_at, cutoff)));
    if (stale.length === 0) return 0;

    for (const user of stale) {
      await db
        .update(auditLog)
        .set({
          user_id: null,
          actor_pseudonym: pseudonymForDeletedUser(user.id),
        })
        .where(eq(auditLog.user_id, user.id));
    }

    const ids = stale.map((row) => row.id);
    const deleted = await db
      .delete(users)
      .where(inArray(users.id, ids))
      .returning({ id: users.id });
    return deleted.length;
  },
};

/** Subidas por trozos que no se terminaron (sus trozos se borran en cascada). */
export const abandonedUploadsPurge: PurgeStrategy = {
  name: 'uploads',
  async purge(db, now) {
    const cutoff = hoursAgo(now, RETENTION.abandonedUploadHours);
    const rows = await db
      .delete(uploads)
      .where(lt(uploads.created_at, cutoff))
      .returning({ id: uploads.id });
    return rows.length;
  },
};

export const RETENTION_STRATEGIES: readonly PurgeStrategy[] = [
  pendingSubscribersPurge,
  auditLogPurge,
  sessionsPurge,
  knownDevicesPurge,
  rateLimitsPurge,
  altchaUsedPurge,
  invitationsPurge,
  passwordResetsPurge,
  deletedUsersPurge,
  abandonedUploadsPurge,
];

/** Ejecuta todas las purgas de retención aislando errores para no bloquear la publicación diaria. */
export async function runRetentionPurges(
  db: Database,
  now: Date = new Date(),
  strategies: readonly PurgeStrategy[] = RETENTION_STRATEGIES,
  log: (message: string, error: unknown) => void = (message, error) =>
    console.error(message, sanitizeErrorForLog(error)),
): Promise<PurgeResult[]> {
  const results: PurgeResult[] = [];
  for (const strategy of strategies) {
    try {
      const deleted = await strategy.purge(db, now);
      results.push({ name: strategy.name, deleted });
    } catch (error) {
      log(`[retention] falló purga "${strategy.name}"`, error);
      results.push({ name: strategy.name, deleted: 0, failed: true });
    }
  }
  return results;
}
