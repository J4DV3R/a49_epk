import type { Id } from '@core/domain/types';
import type { IpHasher } from '../ipHash';
import { slot, type PipelineContext, type Step } from '../pipeline';
import { principalSlot } from './auth';
import { ipHashOf } from './rateLimit';

/**
 * Registro de auditoría (RF-37): quién cambió qué y cuándo. El handler describe la acción con
 * `recordAudit(ctx, { action, entity, entity_id, diff })` y este paso la guarda solo si la
 * respuesta fue correcta (2xx). La tabla `audit_log` y su `AuditSink` los aporta WP4.
 */
export interface AuditEntry {
  action: string;
  entity: string;
  entity_id?: Id | null;
  diff?: unknown;
}

export interface AuditRecord extends AuditEntry {
  user_id: Id | null;
  ip_hash: string | null;
  at: Date;
}

export interface AuditSink {
  record(entry: AuditRecord): Promise<void>;
}

/** Destino en memoria (pruebas). */
export class MemoryAuditSink implements AuditSink {
  readonly records: AuditRecord[] = [];

  async record(entry: AuditRecord): Promise<void> {
    this.records.push(entry);
  }
}

const auditSlot = slot<AuditEntry[]>('audit');

/** Anota una acción para el paso `audit` (puede llamarse varias veces). */
export function recordAudit(ctx: PipelineContext, entry: AuditEntry): void {
  const entries = auditSlot.peek(ctx) ?? [];
  entries.push(entry);
  auditSlot.set(ctx, entries);
}

export interface AuditOptions {
  /** El destino, o una función que lo crea en el primer uso. */
  sink: AuditSink | (() => AuditSink);
  hasher: IpHasher;
  log?: (message: string, error: unknown) => void;
}

export function audit({
  sink,
  hasher,
  log = (message, error) => console.error(message, error),
}: AuditOptions): Step {
  return async (ctx, next) => {
    const response = await next();
    const entries = auditSlot.peek(ctx);
    if (!entries?.length || response.status < 200 || response.status >= 300) return response;

    const target = typeof sink === 'function' ? sink() : sink;
    const base = {
      user_id: principalSlot.peek(ctx)?.userId ?? null,
      ip_hash: ipHashOf(ctx, hasher),
      at: ctx.now,
    };
    for (const entry of entries) {
      try {
        await target.record({ ...entry, ...base });
      } catch (error) {
        // La acción ya está hecha: no se revierte la respuesta, pero el fallo queda en el log.
        log('[audit] no se pudo registrar la acción', error);
      }
    }
    return response;
  };
}
