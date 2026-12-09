import { Secret, TOTP } from 'otpauth';

/**
 * Segundo factor TOTP estándar (RFC 6238, `otpauth`, 6 dígitos / 30 s).
 * La clave se cifra antes de guardarse en `users.totp_secret_enc`.
 */
export const TOTP_ISSUER = 'A-49';
export const TOTP_PERIOD_SECONDS = 30;
export const TOTP_DIGITS = 6;
const TOTP_WINDOW = 1;

function createTotp(label: string, secretBase32: string): TOTP {
  return new TOTP({
    issuer: TOTP_ISSUER,
    label,
    algorithm: 'SHA1',
    digits: TOTP_DIGITS,
    period: TOTP_PERIOD_SECONDS,
    secret: Secret.fromBase32(secretBase32),
  });
}

export interface TotpSetup {
  secretBase32: string;
  otpauthUri: string;
}

/** Genera un secreto TOTP nuevo (160 bits) y su URI `otpauth://` para código QR. */
export function generateTotpSetup(email: string): TotpSetup {
  const secret = new Secret({ size: 20 });
  const totp = createTotp(email, secret.base32);
  return {
    secretBase32: secret.base32,
    otpauthUri: totp.toString(),
  };
}

/** Normaliza un código introducido por la persona (quita espacios y guiones). */
export function normalizeTotpCode(code: string): string {
  return code.replace(/[\s-]+/g, '').trim();
}

/** Comprueba un código TOTP de 6 dígitos con ventana ±1 período (30 s). */
export function verifyTotpCode(
  secretBase32: string,
  code: string,
  now: Date = new Date(),
): boolean {
  const normalized = normalizeTotpCode(code);
  if (!/^\d{6}$/.test(normalized)) return false;
  try {
    const totp = createTotp(TOTP_ISSUER, secretBase32);
    return (
      totp.validate({
        token: normalized,
        window: TOTP_WINDOW,
        timestamp: now.getTime(),
      }) !== null
    );
  } catch {
    return false;
  }
}
