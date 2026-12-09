import { TooManyRequestsError } from '../errors';
import { networkKey, type IpHasher } from '../ipHash';
import { slot, type PipelineContext, type Step } from '../pipeline';

/**
 * Rate limit por IP (con hash y sal diaria) y ventana fija. El contador vive en un
 * `RateLimitStore`: en producción la tabla `rate_limits` (`DbRateLimitStore`), en pruebas y
 * desarrollo, memoria.
 */
export interface RateLimitHit {
  /** Peticiones dentro de la ventana actual, incluida esta. */
  count: number;
  windowStart: Date;
}

export interface RateLimitStore {
  hit(bucket: string, key: string, windowMs: number, now: Date): Promise<RateLimitHit>;
}

/** Contador en memoria (una instancia por proceso). */
export class MemoryRateLimitStore implements RateLimitStore {
  readonly #entries = new Map<string, RateLimitHit>();
  readonly #maxEntries: number;

  constructor({ maxEntries = 10_000 }: { maxEntries?: number } = {}) {
    this.#maxEntries = maxEntries;
  }

  async hit(bucket: string, key: string, windowMs: number, now: Date): Promise<RateLimitHit> {
    const id = `${bucket}\u0000${key}`;
    const current = this.#entries.get(id);
    const expired = !current || now.getTime() - current.windowStart.getTime() >= windowMs;
    const next = expired
      ? { count: 1, windowStart: now }
      : { count: current.count + 1, windowStart: current.windowStart };
    this.#entries.delete(id);
    this.#entries.set(id, next);
    if (this.#entries.size > this.#maxEntries) {
      // Se descarta la entrada más antigua (orden de inserción).
      const oldest = this.#entries.keys().next().value;
      if (oldest !== undefined) this.#entries.delete(oldest);
    }
    return { ...next };
  }
}

/**
 * Hash de la red de la petición (la IPv4, o el /64 de una IPv6: `networkKey`), calculado una vez
 * y compartido con otros pasos (auditoría).
 */
export const ipHashSlot = slot<string>('ipHash');

export function ipHashOf(ctx: PipelineContext, hasher: IpHasher): string {
  const known = ipHashSlot.peek(ctx);
  if (known) return known;
  const hash = hasher(networkKey(ctx.clientAddress), ctx.now);
  ipHashSlot.set(ctx, hash);
  return hash;
}

export interface RateLimitOptions {
  /** Nombre del contador: un endpoint o una acción (`altcha-challenge`, `login`…). */
  bucket: string;
  /** Peticiones permitidas por ventana. */
  limit: number;
  windowSeconds: number;
  /** El contador, o una función que lo crea en el primer uso. */
  store: RateLimitStore | (() => RateLimitStore);
  hasher: IpHasher;
}

export function rateLimit(options: RateLimitOptions): Step {
  const { bucket, limit, windowSeconds } = options;
  if (!Number.isInteger(limit) || limit < 1) throw new Error('rateLimit: limit debe ser ≥ 1');
  if (!(windowSeconds > 0)) throw new Error('rateLimit: windowSeconds debe ser > 0');
  const windowMs = windowSeconds * 1000;

  return async (ctx, next) => {
    const key = ipHashOf(ctx, options.hasher);
    const store = typeof options.store === 'function' ? options.store() : options.store;
    const { count, windowStart } = await store.hit(bucket, key, windowMs, ctx.now);
    if (count > limit) {
      const remainingMs = windowStart.getTime() + windowMs - ctx.now.getTime();
      throw new TooManyRequestsError(remainingMs / 1000);
    }
    return next();
  };
}
