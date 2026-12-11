import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  altchaUsed,
  auditLog,
  invitations,
  knownDevices,
  passwordResets,
  rateLimits,
  uploadChunks,
  uploads,
  sessions,
  subscribers,
  users,
} from '../db/schema';
import { createTestDatabase, type TestDatabase } from '../db/testing';
import {
  pseudonymForDeletedUser,
  RETENTION,
  RETENTION_STRATEGIES,
  runRetentionPurges,
} from './retention';

const MIN_MS = 60 * 1000;
const HOUR_MS = 60 * MIN_MS;
const DAY_MS = 24 * HOUR_MS;
const NOW = new Date('2026-12-10T03:00:00Z');

const beforeThreshold = (ms: number) => new Date(NOW.getTime() - ms + MIN_MS);
const pastThreshold = (ms: number) => new Date(NOW.getTime() - ms - MIN_MS);

let t: TestDatabase;

beforeAll(async () => {
  t = await createTestDatabase();
});
afterAll(() => t.close());
beforeEach(() => t.reset());

describe('retención y purgas diarias (ADR-0002 §2.1)', () => {
  it('incluye exactamente las 10 estrategias esperadas', () => {
    expect(RETENTION_STRATEGIES).toHaveLength(10);
  });

  it('purga cada tabla justo al superar su plazo y conserva 1 minuto antes', async () => {
    const keepUser = 'user-keep';
    const purgeUser = 'user-purge';
    await t.db.insert(users).values([
      {
        id: keepUser,
        email: 'keep@a49.test',
        name: 'Keep',
        role: 'editor' as const,
        password_hash: 'h',
        totp_secret_enc: 'e',
        deleted_at: beforeThreshold(RETENTION.deletedUserDays * DAY_MS),
      },
      {
        id: purgeUser,
        email: 'purge@a49.test',
        name: 'Purge',
        role: 'editor' as const,
        password_hash: 'h',
        totp_secret_enc: 'e',
        deleted_at: pastThreshold(RETENTION.deletedUserDays * DAY_MS),
      },
    ]);

    await t.db.insert(subscribers).values([
      {
        id: 'sub-keep-pending',
        email: 'pending-fresh@a49.test',
        status: 'pending',
        unsubscribe_token_hash: 'u1',
        created_at: beforeThreshold(RETENTION.pendingSubscriberDays * DAY_MS),
      },
      {
        id: 'sub-purge-pending',
        email: 'pending-old@a49.test',
        status: 'pending',
        unsubscribe_token_hash: 'u2',
        created_at: pastThreshold(RETENTION.pendingSubscriberDays * DAY_MS),
      },
      {
        id: 'sub-keep-confirmed',
        email: 'confirmed@a49.test',
        status: 'confirmed',
        unsubscribe_token_hash: 'u3',
        created_at: pastThreshold(365 * DAY_MS),
        confirmed_at: pastThreshold(365 * DAY_MS),
      },
    ]);

    await t.db.insert(auditLog).values([
      {
        id: 'aud-keep-user-ref',
        user_id: purgeUser,
        action: 'concerts.update',
        entity: 'concerts',
        created_at: beforeThreshold(RETENTION.auditLogDays * DAY_MS),
      },
      {
        id: 'aud-purge-old',
        user_id: keepUser,
        action: 'concerts.create',
        entity: 'concerts',
        created_at: pastThreshold(RETENTION.auditLogDays * DAY_MS),
      },
    ]);

    await t.db.insert(sessions).values([
      {
        id: 'sess-keep-active',
        user_id: keepUser,
        token_hash: 'th1',
        csrf_token: 'c1',
        state: 'active',
        expires_at: beforeThreshold(RETENTION.expiredSessionDays * DAY_MS),
      },
      {
        id: 'sess-purge-expired',
        user_id: keepUser,
        token_hash: 'th2',
        csrf_token: 'c2',
        state: 'active',
        expires_at: pastThreshold(RETENTION.expiredSessionDays * DAY_MS),
      },
      {
        id: 'sess-purge-pending2fa',
        user_id: keepUser,
        token_hash: 'th3',
        csrf_token: 'c3',
        state: 'pending_2fa',
        expires_at: new Date(NOW.getTime() - MIN_MS),
      },
    ]);

    await t.db.insert(knownDevices).values([
      {
        id: 'dev-keep',
        user_id: keepUser,
        ua_summary: 'Chrome Windows',
        last_seen_at: beforeThreshold(RETENTION.knownDeviceDays * DAY_MS),
      },
      {
        id: 'dev-purge',
        user_id: keepUser,
        ua_summary: 'Firefox Linux',
        last_seen_at: pastThreshold(RETENTION.knownDeviceDays * DAY_MS),
      },
    ]);

    await t.db.insert(rateLimits).values([
      {
        bucket: 'contact',
        ip_hash: 'ip-keep',
        window_start: beforeThreshold(RETENTION.rateLimitHours * HOUR_MS),
      },
      {
        bucket: 'contact',
        ip_hash: 'ip-purge',
        window_start: pastThreshold(RETENTION.rateLimitHours * HOUR_MS),
      },
    ]);

    await t.db.insert(altchaUsed).values([
      {
        id: 'alt-keep',
        expires_at: new Date(NOW.getTime() + MIN_MS),
        created_at: NOW,
      },
      {
        id: 'alt-purge',
        expires_at: new Date(NOW.getTime() - MIN_MS),
        created_at: pastThreshold(RETENTION.altchaUsedHours * HOUR_MS),
      },
    ]);

    await t.db.insert(invitations).values([
      {
        id: 'inv-keep',
        email: 'inv-keep@a49.test',
        name: 'Inv Keep',
        role: 'editor',
        token_hash: 'ih1',
        expires_at: beforeThreshold(RETENTION.invitationDays * DAY_MS),
      },
      {
        id: 'inv-purge',
        email: 'inv-purge@a49.test',
        name: 'Inv Purge',
        role: 'editor',
        token_hash: 'ih2',
        expires_at: pastThreshold(RETENTION.invitationDays * DAY_MS),
      },
    ]);

    await t.db.insert(passwordResets).values([
      {
        id: 'rst-keep',
        user_id: keepUser,
        token_hash: 'rh1',
        expires_at: beforeThreshold(RETENTION.passwordResetDays * DAY_MS),
      },
      {
        id: 'rst-purge',
        user_id: keepUser,
        token_hash: 'rh2',
        expires_at: pastThreshold(RETENTION.passwordResetDays * DAY_MS),
      },
    ]);

    await t.db.insert(uploads).values([
      {
        id: 'up-keep',
        user_id: keepUser,
        filename: 'rider.pdf',
        content_type: 'application/pdf',
        size: 10,
        created_at: beforeThreshold(RETENTION.abandonedUploadHours * HOUR_MS),
      },
      {
        id: 'up-purge',
        user_id: keepUser,
        filename: 'dossier.pdf',
        content_type: 'application/pdf',
        size: 10,
        created_at: pastThreshold(RETENTION.abandonedUploadHours * HOUR_MS),
      },
    ]);
    await t.db.insert(uploadChunks).values({ upload_id: 'up-purge', index: 0, data: 'AA==' });

    const summary = await runRetentionPurges(t.db, NOW);
    expect(Object.fromEntries(summary.map((s) => [s.name, s.deleted]))).toEqual({
      pending_subscribers: 1,
      audit_log: 1,
      sessions: 2,
      known_devices: 1,
      rate_limits: 1,
      altcha_used: 1,
      invitations: 1,
      password_resets: 1,
      deleted_users: 1,
      uploads: 1,
    });
    expect((await t.db.select().from(uploads)).map((u) => u.id)).toEqual(['up-keep']);
    expect(await t.db.select().from(uploadChunks)).toHaveLength(0);

    const remainingSubs = await t.db.select().from(subscribers);
    expect(remainingSubs.map((s) => s.id).sort()).toEqual([
      'sub-keep-confirmed',
      'sub-keep-pending',
    ]);

    const [pseudonymizedAudit] = await t.db
      .select()
      .from(auditLog)
      .where(eq(auditLog.id, 'aud-keep-user-ref'));
    expect(pseudonymizedAudit?.user_id).toBeNull();
    expect(pseudonymizedAudit?.actor_pseudonym).toBe(pseudonymForDeletedUser(purgeUser));

    const remainingUsers = await t.db.select().from(users);
    expect(remainingUsers.map((u) => u.id)).toEqual([keepUser]);
  });
});
