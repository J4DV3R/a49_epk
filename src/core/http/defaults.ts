import { IP_HASH_SECRET } from 'astro:env/server';
import { getDb, isDatabaseConfigured } from '../db';
import { DbRateLimitStore } from './DbRateLimitStore';
import { createEphemeralIpHasher, createIpHasher, type IpHasher } from './ipHash';
import { MemoryRateLimitStore, rateLimit, type RateLimitStore } from './steps/rateLimit';

/**
 * Piezas del pipeline configuradas con el entorno (`astro:env`). Los pasos en sí no leen el
 * entorno: así se prueban con dobles.
 */

let hasher: IpHasher | undefined;

/** Hash de IP con `IP_HASH_SECRET` (o un secreto del proceso en desarrollo). */
export const defaultIpHasher: IpHasher = (ip, now) => {
  if (!hasher) {
    if (IP_HASH_SECRET) {
      hasher = createIpHasher(IP_HASH_SECRET);
    } else {
      console.warn('[http] sin IP_HASH_SECRET: hash de IP con un secreto temporal del proceso');
      hasher = createEphemeralIpHasher();
    }
  }
  return hasher(ip, now);
};

let store: RateLimitStore | undefined;

/** Contadores en `rate_limits`; sin base de datos (solo en desarrollo), en memoria. */
export function defaultRateLimitStore(): RateLimitStore {
  if (!store) {
    if (isDatabaseConfigured()) {
      store = new DbRateLimitStore(getDb);
    } else {
      console.warn('[http] sin DATABASE_URL: rate limit solo en memoria');
      store = new MemoryRateLimitStore();
    }
  }
  return store;
}

/** Rate limit por IP con el almacén y el hash por defecto. */
export function limitByIp(bucket: string, limit: number, windowSeconds: number) {
  return rateLimit({
    bucket,
    limit,
    windowSeconds,
    store: defaultRateLimitStore,
    hasher: defaultIpHasher,
  });
}
