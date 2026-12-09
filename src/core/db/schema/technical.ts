import { index, integer, pgTable, primaryKey, text, timestamp } from 'drizzle-orm/pg-core';

/**
 * Tablas técnicas (diseño 4.6). No guardan datos personales en claro: la IP solo aparece como
 * hash con sal diaria. Ambas se purgan a las 24 h (ADR-0002 §2.1, WP8).
 */

const instant = (name: string) => timestamp(name, { withTimezone: true, mode: 'date' });

/** Contador por ventana fija para el rate limit (`bucket` = endpoint o acción). */
export const rateLimits = pgTable(
  'rate_limits',
  {
    bucket: text('bucket').notNull(),
    ip_hash: text('ip_hash').notNull(),
    window_start: instant('window_start').notNull(),
    count: integer('count').notNull().default(1),
  },
  (t) => [
    primaryKey({ columns: [t.bucket, t.ip_hash] }),
    index('rate_limits_window_start').on(t.window_start),
  ],
);

/** Retos ALTCHA ya usados (anti-replay) hasta que caducan. */
export const altchaUsed = pgTable(
  'altcha_used',
  {
    id: text('id').primaryKey(),
    expires_at: instant('expires_at').notNull(),
    created_at: instant('created_at').notNull().defaultNow(),
  },
  (t) => [index('altcha_used_expires_at').on(t.expires_at)],
);
