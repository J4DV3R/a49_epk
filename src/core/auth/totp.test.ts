import { Secret, TOTP } from 'otpauth';
import { describe, expect, it } from 'vitest';
import { encodeQrMatrix, renderQrSvg } from './qr';
import { generateTotpSetup, TOTP_ISSUER, verifyTotpCode } from './totp';

describe('TOTP y generación QR', () => {
  it('genera secreto Base32 y URI otpauth:// y valida códigos dentro de la ventana ±1', () => {
    const setup = generateTotpSetup('admin@a49.test');
    expect(setup.otpauthUri).toContain('otpauth://totp/');
    expect(setup.otpauthUri).toContain('issuer=A-49');

    const totp = new TOTP({
      issuer: TOTP_ISSUER,
      label: 'admin@a49.test',
      algorithm: 'SHA1',
      digits: 6,
      period: 30,
      secret: Secret.fromBase32(setup.secretBase32),
    });

    const now = new Date('2026-12-09T12:00:00Z');
    const current = totp.generate({ timestamp: now.getTime() });
    const prev = totp.generate({ timestamp: now.getTime() - 30_000 });
    const farPast = totp.generate({ timestamp: now.getTime() - 120_000 });

    expect(verifyTotpCode(setup.secretBase32, current, now)).toBe(true);
    expect(
      verifyTotpCode(setup.secretBase32, `${current.slice(0, 3)} ${current.slice(3)}`, now),
    ).toBe(true);
    expect(verifyTotpCode(setup.secretBase32, prev, now)).toBe(true);
    expect(verifyTotpCode(setup.secretBase32, farPast, now)).toBe(false);
    expect(verifyTotpCode(setup.secretBase32, '12345', now)).toBe(false);
  });

  it('codifica una matriz QR válida con patrones de búsqueda y genera SVG sin scripts', () => {
    const setup = generateTotpSetup('tecnico@a49.test');
    const { size, modules } = encodeQrMatrix(setup.otpauthUri);
    expect(size).toBeGreaterThanOrEqual(21);
    // Esquina superior izquierda: patrón finder 7x7 con centro oscuro y borde exterior oscuro
    expect(modules[0]).toBe(1);
    expect(modules[3 * size + 3]).toBe(1);
    expect(modules[1 * size + 1]).toBe(0);

    const svg = renderQrSvg(setup.otpauthUri);
    expect(svg.startsWith('<svg ')).toBe(true);
    expect(svg).toContain('role="img"');
    expect(svg).not.toContain('<script');
  });
});
