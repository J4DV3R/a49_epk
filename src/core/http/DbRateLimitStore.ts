import { sql } from 'drizzle-orm';
import type { DatabaseProvider } from '../db/client';
import { rateLimits } from '../db/schema';
import type { RateLimitHit, RateLimitStore } from './steps/rateLimit';

/**
 * Contador del rate limit en la tabla `rate_limits`. Una sola sentencia atómica (sin
 * transacción, que el driver HTTP de Neon no admite): crea el contador o lo incrementa, y lo
 * reinicia si la ventana ha terminado. Las filas se purgan a las 24 h (WP8).
 */
export class DbRateLimitStore implements RateLimitStore {
  constructor(private readonly db: DatabaseProvider) {}

  async hit(bucket: string, key: string, windowMs: number, now: Date): Promise<RateLimitHit> {
    const at = sql`${now.toISOString()}::timestamptz`;
    const cutoff = sql`${new Date(now.getTime() - windowMs).toISOString()}::timestamptz`;
    const expired = sql`${rateLimits.window_start} <= ${cutoff}`;
    const [row] = await this.db()
      .insert(rateLimits)
      .values({ bucket, ip_hash: key, window_start: now, count: 1 })
      .onConflictDoUpdate({
        target: [rateLimits.bucket, rateLimits.ip_hash],
        set: {
          count: sql`case when ${expired} then 1 else ${rateLimits.count} + 1 end`,
          window_start: sql`case when ${expired} then ${at} else ${rateLimits.window_start} end`,
        },
      })
      .returning({ count: rateLimits.count, windowStart: rateLimits.window_start });
    if (!row) throw new Error('rate_limits: la base de datos no devolvió el contador');
    return row;
  }
}
