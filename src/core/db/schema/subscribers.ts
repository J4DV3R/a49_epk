import { index, pgEnum, pgTable, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core';

/**
 * Suscriptores de la newsletter y lista de supresión (WP8, ADR-0002 §2.1, R-16).
 * Solo importa de `drizzle-orm`: drizzle-kit carga este archivo fuera de Astro.
 */

const instant = (name: string) => timestamp(name, { withTimezone: true, mode: 'date' });

export const subscriberStatus = pgEnum('subscriber_status', ['pending', 'confirmed']);

export const suppressionReason = pgEnum('suppression_reason', [
  'unsubscribed',
  'bounced',
  'complained',
]);

/** Suscriptores pendientes de confirmar (purga a los 7 días) o confirmados (doble opt-in). */
export const subscribers = pgTable(
  'subscribers',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    email: text('email').notNull().unique(),
    locale: text('locale').notNull().default('es'),
    status: subscriberStatus('status').notNull().default('pending'),
    confirm_token_hash: text('confirm_token_hash'),
    confirm_expires_at: instant('confirm_expires_at'),
    unsubscribe_token_hash: text('unsubscribe_token_hash').notNull(),
    consent_version: text('consent_version').notNull().default('v1'),
    consented_at: instant('consented_at').notNull().defaultNow(),
    confirmed_at: instant('confirmed_at'),
    created_at: instant('created_at').notNull().defaultNow(),
    updated_at: instant('updated_at')
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    index('subscribers_status_idx').on(t.status),
    index('subscribers_confirm_token_idx').on(t.confirm_token_hash),
    index('subscribers_confirm_expires_idx').on(t.confirm_expires_at),
    uniqueIndex('subscribers_unsub_token_uidx').on(t.unsubscribe_token_hash),
  ],
);

/** Lista de supresión con hash SHA-256 del correo para no conservar el dato en claro tras la baja. */
export const suppressionList = pgTable('suppression_list', {
  email_hash: text('email_hash').primaryKey(),
  reason: suppressionReason('reason').notNull().default('unsubscribed'),
  created_at: instant('created_at').notNull().defaultNow(),
});

export type SubscriberRow = typeof subscribers.$inferSelect;
export type NewSubscriberRow = typeof subscribers.$inferInsert;
export type SuppressionRow = typeof suppressionList.$inferSelect;
