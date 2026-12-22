import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { MemoryMailAdapter } from '@core/adapters/mail';
import { users } from '@core/db/schema';
import { createTestDatabase, type TestDatabase } from '@core/db/testing';
import { EventBus } from '@core/events/bus';
import type { DomainEvents } from '@core/events/types';
import { MemoryAuditSink } from '@core/http/steps/audit';
import { DbAuditSink, listAuditLog } from './audit';
import { checkAndRecordDevice, KNOWN_DEVICE_TTL_MS, summarizeUserAgent } from './devices';
import {
  isLocked,
  lockoutDurationMs,
  LOGIN_MAX_FAILURES,
  recordFailedAttempt,
  resetFailedAttempts,
} from './lockout';
import { subscribeSecurityNotifications } from './notifications';

let t: TestDatabase;

beforeAll(async () => {
  t = await createTestDatabase();
});
afterAll(() => t.close());
beforeEach(() => t.reset());

async function seedUser() {
  const [user] = await t.db
    .insert(users)
    .values({
      email: 'seguridad@a49.test',
      name: 'User',
      role: 'editor',
      password_hash: 'h',
      totp_secret_enc: 'e',
    })
    .returning();
  if (!user) throw new Error('expected user');
  return user;
}

describe('bloqueo progresivo, dispositivo nuevo (90 días) y avisos de seguridad', () => {
  it('aplica el calendario de bloqueo progresivo y se reinicia tras éxito', async () => {
    expect(lockoutDurationMs(1)).toBe(0);
    expect(lockoutDurationMs(4)).toBe(0);
    expect(lockoutDurationMs(5)).toBe(60_000);
    expect(lockoutDurationMs(6)).toBe(300_000);
    expect(lockoutDurationMs(7)).toBe(900_000);
    expect(lockoutDurationMs(8)).toBe(1_800_000);
    expect(lockoutDurationMs(12)).toBe(3_600_000);

    const user = await seedUser();
    const now = new Date('2026-12-09T12:00:00Z');
    for (let i = 1; i <= 4; i++) {
      const res = await recordFailedAttempt(t.db, user.id, now);
      expect(res.lockedUntil).toBeNull();
    }
    const fifth = await recordFailedAttempt(t.db, user.id, now);
    expect(fifth.lockedUntil?.getTime()).toBe(now.getTime() + 60_000);
    expect(isLocked({ locked_until: fifth.lockedUntil }, now)).toBe(true);
    expect(isLocked({ locked_until: fifth.lockedUntil }, new Date(now.getTime() + 60_001))).toBe(
      false,
    );

    await resetFailedAttempts(t.db, user.id);
    const [fresh] = await t.db.select().from(users).where(eq(users.id, user.id));
    expect(fresh?.failed_attempts).toBe(0);
    expect(fresh?.locked_until).toBeNull();
  });

  it('al entrar, muchos fallos seguidos no bloquean más de un minuto', async () => {
    const user = await seedUser();
    const now = new Date('2026-12-22T12:00:00Z');
    let last;
    for (let i = 1; i <= 12; i++) {
      last = await recordFailedAttempt(t.db, user.id, now, LOGIN_MAX_FAILURES);
    }
    expect(last?.lockedUntil?.getTime()).toBe(now.getTime() + 60_000);
    // Las contraseñas malas de otra persona no dejan a un solo error del 2FA de una hora fuera.
    expect(last?.failedAttempts).toBe(5);
    const twoFactor = await recordFailedAttempt(t.db, user.id, now);
    expect(twoFactor.lockedUntil?.getTime()).toBe(now.getTime() + 300_000);
    // Los fallos del 2FA sí siguen el calendario completo, y una contraseña mala no los rebaja.
    for (let i = 7; i <= 9; i++) last = await recordFailedAttempt(t.db, user.id, now);
    expect(last?.lockedUntil?.getTime()).toBe(now.getTime() + 3_600_000);
    last = await recordFailedAttempt(t.db, user.id, now, LOGIN_MAX_FAILURES);
    expect(last.failedAttempts).toBe(9);
    expect(last.lockedUntil?.getTime()).toBe(now.getTime() + 60_000);
  });

  it('detecta dispositivo nuevo tras 90 días y registra resumen de UA', async () => {
    expect(
      summarizeUserAgent(
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0.0.0 Safari/537.36',
      ),
    ).toBe('Chrome / Windows');
    expect(summarizeUserAgent(null)).toBe('Desconocido');

    const user = await seedUser();
    const day0 = new Date('2026-01-01T10:00:00Z');
    expect(await checkAndRecordDevice(t.db, user.id, 'Chrome / Windows', day0)).toEqual({
      isNew: true,
      uaSummary: 'Chrome / Windows',
    });
    expect(
      await checkAndRecordDevice(
        t.db,
        user.id,
        'Chrome / Windows',
        new Date(day0.getTime() + 10 * 24 * 60 * 60 * 1000),
      ),
    ).toEqual({
      isNew: false,
      uaSummary: 'Chrome / Windows',
    });

    // Pasados 90 días desde el último uso vuelve a contar como dispositivo nuevo
    const dayLater = new Date(day0.getTime() + 10 * 24 * 60 * 60 * 1000 + KNOWN_DEVICE_TTL_MS + 1);
    expect(await checkAndRecordDevice(t.db, user.id, 'Chrome / Windows', dayLater)).toEqual({
      isNew: true,
      uaSummary: 'Chrome / Windows',
    });
  });

  it('emite avisos hacia MailAdapter y los registra en audit_log', async () => {
    const user = await seedUser();
    const bus = new EventBus<DomainEvents>();
    const mail = new MemoryMailAdapter();
    const memAudit = new MemoryAuditSink();
    const dbAudit = new DbAuditSink(() => t.db);

    subscribeSecurityNotifications(bus, {
      mail,
      auditSink: {
        async record(entry) {
          await memAudit.record(entry);
          await dbAudit.record(entry);
        },
      },
    });

    const at = new Date('2026-12-09T13:00:00Z');
    await bus.emit('auth.new_device', {
      userId: user.id,
      email: user.email,
      uaSummary: 'Firefox / macOS',
      ipHash: 'h1',
      at,
    });
    await bus.emit('auth.password_changed', {
      userId: user.id,
      email: user.email,
      reason: 'admin_reset',
      ipHash: 'h2',
      at,
    });

    expect(mail.sent).toHaveLength(2);
    expect(memAudit.records.map((r) => r.action)).toEqual([
      'auth.new_device',
      'auth.password_changed',
    ]);
    const logged = await listAuditLog(() => t.db, { userId: user.id });
    expect(logged).toHaveLength(2);
  });
});
