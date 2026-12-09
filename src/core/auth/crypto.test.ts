import { randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  decryptSecret,
  encryptSecret,
  generateToken,
  hashToken,
  parseEncryptionKey,
  timingSafeEqualText,
} from './crypto';

describe('crypto de cuentas', () => {
  const key = randomBytes(32);

  it('valida la clave AES-256-GCM de exactamente 32 bytes', () => {
    const encoded = key.toString('base64');
    expect(parseEncryptionKey(encoded).equals(key)).toBe(true);
    expect(() => parseEncryptionKey('')).toThrow();
    expect(() => parseEncryptionKey(randomBytes(16).toString('base64'))).toThrow();
  });

  it('cifra y descifra secretos TOTP con AES-256-GCM y rechaza manipulación o clave distinta', () => {
    const plaintext = 'JBSWY3DPEHPK3PXP';
    const ciphertext = encryptSecret(plaintext, key);
    expect(ciphertext.startsWith('v1:')).toBe(true);
    expect(ciphertext).not.toContain(plaintext);
    expect(decryptSecret(ciphertext, key)).toBe(plaintext);

    const otherKey = randomBytes(32);
    expect(() => decryptSecret(ciphertext, otherKey)).toThrow();

    const parts = ciphertext.split(':');
    const tampered = `${parts[0]}:${parts[1]}:${parts[2]}:AAAA`;
    expect(() => decryptSecret(tampered, key)).toThrow();
  });

  it('genera tokens aleatorios, hashes SHA-256 deterministas y compara en tiempo constante', () => {
    const a = generateToken(32);
    const b = generateToken(32);
    expect(a).not.toBe(b);
    expect(hashToken(a)).toMatch(/^[0-9a-f]{64}$/);
    expect(hashToken(a)).toBe(hashToken(a));
    expect(timingSafeEqualText('secreto-1', 'secreto-1')).toBe(true);
    expect(timingSafeEqualText('secreto-1', 'secreto-2')).toBe(false);
  });
});
