import { createHash, createHmac, randomBytes } from 'node:crypto';
import { ALTCHA_HMAC_KEY, CRON_SECRET, IP_HASH_SECRET } from 'astro:env/server';

/**
 * Utilidades criptográficas y cabeceras RFC 8058 para la newsletter (WP8, R-16).
 * Ningún token en claro se guarda en BD: confirmación y baja solo persisten su hash SHA-256.
 */

export const NEWSLETTER_CONSENT_VERSION = '2026-12-v1';

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function hashEmail(email: string): string {
  return createHash('sha256').update(normalizeEmail(email)).digest('hex');
}

export function generateToken(): string {
  return randomBytes(32).toString('base64url');
}

export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

let ephemeralSecret: string | undefined;
let secretOverride: string | undefined;

export function setNewsletterSecretOverride(secret: string | undefined): void {
  secretOverride = secret;
}

export function getUnsubscribeSecret(): string {
  if (secretOverride) return secretOverride;
  const fromEnv = IP_HASH_SECRET || ALTCHA_HMAC_KEY || CRON_SECRET;
  if (fromEnv) return fromEnv;
  ephemeralSecret ??= randomBytes(32).toString('hex');
  return ephemeralSecret;
}

/**
 * Deriva el token de baja de un suscriptor sin guardar el valor en claro en BD.
 * Al enviar un boletín futuro se puede reconstruir el enlace `List-Unsubscribe` real.
 */
export function unsubscribeTokenFor(subscriberId: string, secret = getUnsubscribeSecret()): string {
  return createHmac('sha256', secret).update(`unsub:${subscriberId}`).digest('base64url');
}

export function buildListUnsubscribeHeaders(
  origin: string,
  unsubToken: string,
): Record<string, string> {
  const base = origin.replace(/\/$/, '');
  const url = `${base}/api/newsletter/unsubscribe?token=${encodeURIComponent(unsubToken)}`;
  return {
    'List-Unsubscribe': `<${url}>`,
    'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
  };
}
