import { createHash } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import {
  assertStrongPassword,
  hashPassword,
  isCompromisedPassword,
  MIN_PASSWORD_LENGTH,
  validatePasswordPolicy,
  verifyPassword,
} from './passwords';

describe('contraseñas (argon2id, política y k-anonimato)', () => {
  it('hashea con argon2id y verifica', async () => {
    const hash = await hashPassword('ensayo-a49-sevilla-2026');
    expect(hash).toMatch(/^\$argon2id\$/);
    expect(await verifyPassword(hash, 'ensayo-a49-sevilla-2026')).toBe(true);
    expect(await verifyPassword(hash, 'otra-clave-distinta-12')).toBe(false);
    expect(await verifyPassword('formato-invalido', 'abc')).toBe(false);
  });

  it(`exige al menos ${MIN_PASSWORD_LENGTH} caracteres, sin control ni solo espacios`, () => {
    expect(validatePasswordPolicy('corta-11chr')).toEqual({ ok: false, reason: 'too_short' });
    expect(validatePasswordPolicy('            ')).toEqual({ ok: false, reason: 'blank' });
    expect(validatePasswordPolicy('clave-con\ncontrol-12')).toEqual({
      ok: false,
      reason: 'control_chars',
    });
    expect(validatePasswordPolicy('x'.repeat(129))).toEqual({ ok: false, reason: 'too_long' });
    expect(validatePasswordPolicy('guitarra-sevilla-2026')).toEqual({ ok: true });
  });

  it('k-anonimato envía solo 5 caracteres del SHA-1 y detecta contraseñas filtradas', async () => {
    const secret = 'correct horse battery staple';
    const sha1 = createHash('sha1').update(secret).digest('hex').toUpperCase();
    const prefix = sha1.slice(0, 5);
    const suffix = sha1.slice(5);

    const fetchMock = vi.fn<typeof fetch>(async (url, init) => {
      expect(String(url)).toBe(`https://api.pwnedpasswords.com/range/${prefix}`);
      expect(String(url)).not.toContain(suffix);
      expect((init?.headers as Record<string, string>)['Add-Padding']).toBe('true');
      return new Response(`00000000000000000000000000000000000:0\n${suffix}:42\n`, {
        status: 200,
      });
    });

    expect(await isCompromisedPassword(secret, { fetchImpl: fetchMock })).toBe(true);
    expect(await isCompromisedPassword('otra-clave-unica-2026-a49', { fetchImpl: fetchMock })).toBe(
      false,
    );

    await expect(
      assertStrongPassword(secret, { checkPwned: true, fetchImpl: fetchMock }),
    ).rejects.toMatchObject({ code: 'compromised_password' });
  });

  it('k-anonimato continúa con aviso si falla la red cuando failOpen es true', async () => {
    const warn = vi.fn();
    const failingFetch: typeof fetch = () => Promise.reject(new Error('network down'));
    expect(
      await isCompromisedPassword('una-clave-segura-2026', {
        fetchImpl: failingFetch,
        log: warn,
      }),
    ).toBe(false);
    expect(warn).toHaveBeenCalledTimes(1);
  });
});
