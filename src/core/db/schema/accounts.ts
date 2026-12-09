import {
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { ROLES } from '../../domain/types';

/**
 * Tablas de cuentas, sesiones, acceso 2FA y auditoría (WP4, diseño 4.6, ADR-0002 §1.1 y §2.1).
 *
 * Solo importa de `drizzle-orm` y rutas relativas: `drizzle-kit` carga este archivo fuera
 * de Astro (sin alias ni `astro:*`).
 */

const id = () =>
  text('id')
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID());

const instant = (name: string) => timestamp(name, { withTimezone: true, mode: 'date' });

export const userRole = pgEnum('user_role', ROLES);

export const emailVerificationStatus = pgEnum('email_verification_status', [
  'provisional',
  'verified',
]);

export const sessionState = pgEnum('session_state', ['pending_2fa', 'active']);

/** Cuentas del panel. El correo tiene estado `provisional` hasta que haya dominio (ADR-0002 §1.1). */
export const users = pgTable('users', {
  id: id(),
  email: text('email').notNull().unique(),
  name: text('name').notNull(),
  role: userRole('role').notNull().default('editor'),
  password_hash: text('password_hash').notNull(),
  totp_secret_enc: text('totp_secret_enc').notNull(),
  email_verification: emailVerificationStatus('email_verification')
    .notNull()
    .default('provisional'),
  failed_attempts: integer('failed_attempts').notNull().default(0),
  locked_until: instant('locked_until'),
  deleted_at: instant('deleted_at'),
  created_at: instant('created_at').notNull().defaultNow(),
  updated_at: instant('updated_at')
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
});

/** Invitaciones de un solo uso (48 h) entregadas en mano (ADR-0002 §1.1). */
export const invitations = pgTable(
  'invitations',
  {
    id: id(),
    email: text('email').notNull(),
    name: text('name').notNull(),
    role: userRole('role').notNull().default('editor'),
    token_hash: text('token_hash').notNull().unique(),
    invited_by: text('invited_by').references(() => users.id, { onDelete: 'set null' }),
    expires_at: instant('expires_at').notNull(),
    used_at: instant('used_at'),
    created_at: instant('created_at').notNull().defaultNow(),
  },
  (t) => [index('invitations_expires_at').on(t.expires_at), index('invitations_email').on(t.email)],
);

/**
 * Sesiones del panel (`__Host-a49_session`).
 * `pending_2fa` solo sirve para completar el segundo factor y caduca a los 10 min (ADR-0002 §2.1).
 */
export const sessions = pgTable(
  'sessions',
  {
    id: id(),
    user_id: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    token_hash: text('token_hash').notNull().unique(),
    state: sessionState('state').notNull().default('pending_2fa'),
    csrf_token: text('csrf_token').notNull(),
    ua_summary: text('ua_summary').notNull().default('Desconocido'),
    ip_hash: text('ip_hash'),
    last_seen_at: instant('last_seen_at').notNull().defaultNow(),
    expires_at: instant('expires_at').notNull(),
    revoked_at: instant('revoked_at'),
    created_at: instant('created_at').notNull().defaultNow(),
  },
  (t) => [index('sessions_user_id').on(t.user_id), index('sessions_expires_at').on(t.expires_at)],
);

/** Dispositivos conocidos en los últimos 90 días (R-07 / ADR-0002 §2.1). */
export const knownDevices = pgTable(
  'known_devices',
  {
    id: id(),
    user_id: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    ua_summary: text('ua_summary').notNull(),
    last_seen_at: instant('last_seen_at').notNull().defaultNow(),
    created_at: instant('created_at').notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('known_devices_user_ua').on(t.user_id, t.ua_summary),
    index('known_devices_last_seen').on(t.last_seen_at),
  ],
);

/** Códigos de recuperación de 2FA de un solo uso (10 por cuenta). */
export const recoveryCodes = pgTable(
  'recovery_codes',
  {
    id: id(),
    user_id: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    code_hash: text('code_hash').notNull(),
    used_at: instant('used_at'),
    created_at: instant('created_at').notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('recovery_codes_user_hash').on(t.user_id, t.code_hash),
    index('recovery_codes_user_id').on(t.user_id),
  ],
);

/** Enlaces de restablecimiento asistido por un admin (30 min, ADR-0002 §1.1). */
export const passwordResets = pgTable(
  'password_resets',
  {
    id: id(),
    user_id: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    token_hash: text('token_hash').notNull().unique(),
    created_by: text('created_by').references(() => users.id, { onDelete: 'set null' }),
    expires_at: instant('expires_at').notNull(),
    used_at: instant('used_at'),
    created_at: instant('created_at').notNull().defaultNow(),
  },
  (t) => [
    index('password_resets_user_id').on(t.user_id),
    index('password_resets_expires_at').on(t.expires_at),
  ],
);

/** Registro de auditoría (RF-37, ADR-0002 §2.1). */
export const auditLog = pgTable(
  'audit_log',
  {
    id: id(),
    user_id: text('user_id').references(() => users.id, { onDelete: 'set null' }),
    actor_pseudonym: text('actor_pseudonym'),
    action: text('action').notNull(),
    entity: text('entity').notNull(),
    entity_id: text('entity_id'),
    diff: jsonb('diff'),
    ip_hash: text('ip_hash'),
    created_at: instant('created_at').notNull().defaultNow(),
  },
  (t) => [
    index('audit_log_created_at').on(t.created_at),
    index('audit_log_user_id').on(t.user_id),
    index('audit_log_entity').on(t.entity),
  ],
);

export type UserRow = typeof users.$inferSelect;
export type InvitationRow = typeof invitations.$inferSelect;
export type SessionRow = typeof sessions.$inferSelect;
export type KnownDeviceRow = typeof knownDevices.$inferSelect;
export type RecoveryCodeRow = typeof recoveryCodes.$inferSelect;
export type PasswordResetRow = typeof passwordResets.$inferSelect;
export type AuditLogRow = typeof auditLog.$inferSelect;
