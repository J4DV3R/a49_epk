import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
  timingSafeEqual,
} from 'node:crypto';

/**
 * Cifrado autenticado (AES-256-GCM) para secretos TOTP en reposo y utilidades criptográficas
 * para tokens de un solo uso y cookies de sesión (WP4, RNF-06).
 */
const ALGORITHM = 'aes-256-gcm';
const KEY_BYTES = 32;
const IV_BYTES = 12;
const TAG_BYTES = 16;
const VERSION = 'v1';

/** Valida y decodifica la clave de cifrado TOTP (32 bytes en base64 o base64url). */
export function parseEncryptionKey(encoded: string): Buffer {
  const trimmed = encoded.trim();
  if (!trimmed) throw new Error('Falta TOTP_ENCRYPTION_KEY');
  const buf = Buffer.from(trimmed, 'base64');
  if (buf.length !== KEY_BYTES) {
    throw new Error(`TOTP_ENCRYPTION_KEY debe decodificar exactamente a ${KEY_BYTES} bytes`);
  }
  return buf;
}

/** Cifra un texto con AES-256-GCM en el formato `v1:<iv>:<tag>:<ciphertext>`. */
export function encryptSecret(plaintext: string, key: Buffer): string {
  if (key.length !== KEY_BYTES) throw new Error(`Clave AES-256 inválida (${key.length} bytes)`);
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv(ALGORITHM, key, iv, { authTagLength: TAG_BYTES });
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${VERSION}:${iv.toString('base64url')}:${tag.toString('base64url')}:${encrypted.toString('base64url')}`;
}

/** Descifra un secreto producido por `encryptSecret`. Falla si está alterado o con clave errónea. */
export function decryptSecret(payload: string, key: Buffer): string {
  if (key.length !== KEY_BYTES) throw new Error(`Clave AES-256 inválida (${key.length} bytes)`);
  const parts = payload.split(':');
  if (parts.length !== 4 || parts[0] !== VERSION) {
    throw new Error('Formato de secreto cifrado no válido');
  }
  const [, ivB64, tagB64, ctB64] = parts as [string, string, string, string];
  const iv = Buffer.from(ivB64, 'base64url');
  const tag = Buffer.from(tagB64, 'base64url');
  const ciphertext = Buffer.from(ctB64, 'base64url');
  if (iv.length !== IV_BYTES || tag.length !== TAG_BYTES) {
    throw new Error('Metadatos de cifrado no válidos');
  }
  const decipher = createDecipheriv(ALGORITHM, key, iv, { authTagLength: TAG_BYTES });
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
}

/** Token aleatorio criptográfico en base64url (por defecto 256 bits). */
export function generateToken(bytes = 32): string {
  return randomBytes(bytes).toString('base64url');
}

/** Hash SHA-256 hexadecimal para almacenar tokens en base de datos sin guardar el secreto. */
export function hashToken(token: string): string {
  return createHash('sha256').update(token, 'utf8').digest('hex');
}

/** Comparación en tiempo constante (hasheando antes para no filtrar longitudes). */
export function timingSafeEqualText(a: string, b: string): boolean {
  const ha = createHash('sha256').update(a, 'utf8').digest();
  const hb = createHash('sha256').update(b, 'utf8').digest();
  return timingSafeEqual(ha, hb);
}
