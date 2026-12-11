import { index, integer, jsonb, pgTable, primaryKey, text, timestamp } from 'drizzle-orm/pg-core';
import { users } from './accounts';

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

/**
 * Subidas por trozos de archivos grandes (PDF o fotos en alta del kit de prensa): cada petición
 * a Vercel admite unos 4,5 MB, así que el navegador manda el archivo en trozos que se guardan
 * aquí hasta juntarlos y subirlos al repositorio. Se borran al terminar y, si se abandonan, en la
 * purga diaria (24 h).
 */
export const uploads = pgTable(
  'uploads',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    user_id: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    filename: text('filename').notNull(),
    content_type: text('content_type').notNull(),
    size: integer('size').notNull(),
    /** Campos del formulario de subida (tipo, versión, alt, crédito…). */
    fields: jsonb('fields').$type<Record<string, string>>().notNull().default({}),
    /** Elemento de la biblioteca que se sustituye, si es una sustitución. */
    replace_id: text('replace_id'),
    created_at: instant('created_at').notNull().defaultNow(),
  },
  (t) => [index('uploads_created_at').on(t.created_at)],
);

/** Trozos de una subida, en base64 (como mucho, unos 4,7 MB cada uno). */
export const uploadChunks = pgTable(
  'upload_chunks',
  {
    upload_id: text('upload_id')
      .notNull()
      .references(() => uploads.id, { onDelete: 'cascade' }),
    index: integer('index').notNull(),
    data: text('data').notNull(),
  },
  (t) => [primaryKey({ columns: [t.upload_id, t.index] })],
);
