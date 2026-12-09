import { and, desc, eq, type SQL } from 'drizzle-orm';
import type { DatabaseProvider } from '@core/db/client';
import { auditLog, type AuditLogRow } from '@core/db/schema';
import type { AuditRecord, AuditSink } from '@core/http/steps/audit';

/** Almacén de auditoría en `audit_log` (RF-37, R-07). */
export class DbAuditSink implements AuditSink {
  readonly #db: DatabaseProvider;

  constructor(db: DatabaseProvider) {
    this.#db = db;
  }

  async record(entry: AuditRecord): Promise<void> {
    await this.#db()
      .insert(auditLog)
      .values({
        user_id: entry.user_id,
        action: entry.action,
        entity: entry.entity,
        entity_id: entry.entity_id ?? null,
        diff: entry.diff ?? null,
        ip_hash: entry.ip_hash,
        created_at: entry.at,
      });
  }
}

export interface ListAuditOptions {
  limit?: number;
  offset?: number;
  entity?: string;
  userId?: string;
}

export async function listAuditLog(
  db: DatabaseProvider,
  { limit = 50, offset = 0, entity, userId }: ListAuditOptions = {},
): Promise<AuditLogRow[]> {
  const safeLimit = Math.min(100, Math.max(1, Math.trunc(limit)));
  const safeOffset = Math.max(0, Math.trunc(offset));
  const conditions: SQL[] = [];
  if (entity) conditions.push(eq(auditLog.entity, entity));
  if (userId) conditions.push(eq(auditLog.user_id, userId));

  return db()
    .select()
    .from(auditLog)
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(desc(auditLog.created_at))
    .limit(safeLimit)
    .offset(safeOffset);
}
