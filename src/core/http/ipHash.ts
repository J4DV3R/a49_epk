import { createHmac, randomBytes } from 'node:crypto';

/**
 * Hash de la IP con sal diaria (diseño 4.6): HMAC-SHA-256 con un secreto del servidor y la
 * fecha (UTC). La IP nunca se guarda en claro y el hash de un día no se puede relacionar con
 * el del día siguiente. Lo usan el rate limit (WP3) y la auditoría (WP4).
 */
export type IpHasher = (ip: string, now: Date) => string;

export function dailySalt(now: Date): string {
  return now.toISOString().slice(0, 10);
}

export function createIpHasher(secret: string): IpHasher {
  if (!secret) throw new Error('El secreto del hash de IP no puede estar vacío.');
  return (ip, now) =>
    createHmac('sha256', secret)
      .update(`${dailySalt(now)}|${ip}`)
      .digest('base64url');
}

/**
 * Hasher con un secreto aleatorio del proceso, para desarrollo sin `IP_HASH_SECRET`. Cada
 * instancia tiene su propio secreto, así que en producción el secreto debe estar definido.
 */
export function createEphemeralIpHasher(): IpHasher {
  return createIpHasher(randomBytes(32).toString('base64url'));
}
