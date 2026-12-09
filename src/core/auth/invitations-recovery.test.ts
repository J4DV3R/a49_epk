import { randomBytes } from 'node:crypto';
import { TOTP, Secret } from 'otpauth';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createTestDatabase, type TestDatabase } from '@core/db/testing';
import { bootstrapAdmin } from '../../../scripts/admin-bootstrap';
import {
  acceptInvitation,
  createInvitation,
  INVITATION_TTL_MS,
  peekInvitation,
} from './invitations';
import {
  consumePasswordReset,
  consumeRecoveryCode,
  createPasswordReset,
  PASSWORD_RESET_TTL_MS,
  peekPasswordReset,
  RECOVERY_CODE_COUNT,
} from './recovery';
import { SessionService } from './sessions';
import { generateTotpSetup, TOTP_ISSUER } from './totp';

let t: TestDatabase;
const KEY = randomBytes(32);

beforeAll(async () => {
  t = await createTestDatabase();
});
afterAll(() => t.close());
beforeEach(() => t.reset());

function currentTotp(secretBase32: string, now: Date): string {
  return new TOTP({
    issuer: TOTP_ISSUER,
    label: 'test',
    algorithm: 'SHA1',
    digits: 6,
    period: 30,
    secret: Secret.fromBase32(secretBase32),
  }).generate({ timestamp: now.getTime() });
}

describe('invitaciones, bootstrap, códigos de recuperación y restablecimiento asistido', () => {
  it('bootstrap + invitación: 48 h, un solo uso, correo provisional y 10 códigos de recuperación', async () => {
    const now = new Date('2026-12-09T10:00:00Z');
    const boot = await bootstrapAdmin(t.db, {
      email: 'Admin@A49.test ',
      name: 'Ana',
      now,
    });
    expect(boot.email).toBe('admin@a49.test');
    expect(boot.acceptPath).toMatch(/^\/admin\/invitacion\?token=/);

    const peek = await peekInvitation(t.db, boot.token, now);
    expect(peek?.role).toBe('admin');

    // Caducada a las 48 h + 1 ms
    expect(
      await peekInvitation(t.db, boot.token, new Date(now.getTime() + INVITATION_TTL_MS + 1)),
    ).toBeNull();

    const totp = generateTotpSetup(boot.email);

    // Un código TOTP erróneo NO quema la invitación
    await expect(
      acceptInvitation(
        t.db,
        {
          token: boot.token,
          password: 'ensayo-largo-sevilla-2026',
          totpSecretBase32: totp.secretBase32,
          totpCode: '000000',
        },
        { encryptionKey: KEY, uaSummary: 'Chrome / Windows', now, checkPwned: false },
      ),
    ).rejects.toMatchObject({ code: 'invalid_totp' });
    expect(await peekInvitation(t.db, boot.token, now)).not.toBeNull();

    // Aceptación válida
    const { user, recoveryCodes } = await acceptInvitation(
      t.db,
      {
        token: boot.token,
        password: 'ensayo-largo-sevilla-2026',
        totpSecretBase32: totp.secretBase32,
        totpCode: currentTotp(totp.secretBase32, now),
      },
      { encryptionKey: KEY, uaSummary: 'Chrome / Windows', now, checkPwned: false },
    );

    expect(user.email_verification).toBe('provisional');
    expect(user.role).toBe('admin');
    expect(recoveryCodes).toHaveLength(RECOVERY_CODE_COUNT);

    // Reutilizar el token falla
    await expect(
      acceptInvitation(
        t.db,
        {
          token: boot.token,
          password: 'otro-ensayo-sevilla-2026',
          totpSecretBase32: totp.secretBase32,
          totpCode: currentTotp(totp.secretBase32, now),
        },
        { encryptionKey: KEY, uaSummary: 'Chrome / Windows', now, checkPwned: false },
      ),
    ).rejects.toMatchObject({ code: 'invalid_token' });

    // Cada código de recuperación funciona una sola vez (ignora guiones y minúsculas)
    const firstCode = recoveryCodes[0] ?? '';
    expect(firstCode).toBeTruthy();
    expect(
      await consumeRecoveryCode(t.db, user.id, firstCode.toLowerCase().replace(/-/g, ' '), now),
    ).toBe(true);
    expect(await consumeRecoveryCode(t.db, user.id, firstCode, now)).toBe(false);

    // Invitar al mismo correo activo falla con 409; bootstrap sin --force también falla
    await expect(
      createInvitation(
        t.db,
        { email: 'admin@a49.test', name: 'Duplicado', role: 'editor', invitedBy: user.id },
        now,
      ),
    ).rejects.toMatchObject({ status: 409 });
    await expect(bootstrapAdmin(t.db, { email: 'otro@a49.test', now })).rejects.toThrow();
  });

  it('restablecimiento asistido: caduca a los 30 min, es de un solo uso y cierra todas las sesiones', async () => {
    const now = new Date('2026-12-09T11:00:00Z');
    const invite = await createInvitation(
      t.db,
      { email: 'editor@a49.test', name: 'Nico', role: 'editor', invitedBy: null },
      now,
    );
    const totp = generateTotpSetup(invite.email);
    const { user } = await acceptInvitation(
      t.db,
      {
        token: invite.token,
        password: 'teclados-sevilla-2026',
        totpSecretBase32: totp.secretBase32,
        totpCode: currentTotp(totp.secretBase32, now),
      },
      { encryptionKey: KEY, uaSummary: 'Chrome / Windows', now, checkPwned: false },
    );

    const sessions = new SessionService(t.db);
    const s1 = await sessions.createActive(
      user.id,
      { uaSummary: 'Chrome / Windows', ipHash: null },
      now,
    );
    const s2 = await sessions.createActive(
      user.id,
      { uaSummary: 'Safari / iOS', ipHash: null },
      now,
    );

    const reset = await createPasswordReset(t.db, { userId: user.id, createdBy: null }, now);
    expect(
      await peekPasswordReset(
        t.db,
        reset.token,
        new Date(now.getTime() + PASSWORD_RESET_TTL_MS + 1),
      ),
    ).toBeNull();

    await consumePasswordReset(
      t.db,
      { token: reset.token, newPassword: 'teclados-nuevos-sevilla-2026' },
      { now, checkPwned: false },
    );

    // Sesiones previas cerradas al instante
    expect(await sessions.resolve(s1.rawToken, now)).toBeNull();
    expect(await sessions.resolve(s2.rawToken, now)).toBeNull();

    // Enlace de un solo uso
    await expect(
      consumePasswordReset(
        t.db,
        { token: reset.token, newPassword: 'otra-clave-larga-sevilla-2026' },
        { now, checkPwned: false },
      ),
    ).rejects.toMatchObject({ code: 'invalid_token' });
  });
});
