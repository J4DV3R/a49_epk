import { getAuthRuntime } from '@core/auth';
import type { Id } from '@core/domain/types';
import type { PipelineContext } from './pipeline';
import { recordAudit } from './steps/audit';

/**
 * Un cambio de contenido hecho desde el panel fuera de los módulos genéricos (fotos de una
 * galería, bloques de página…): se emite `content.saved` / `content.deleted` (publica la web) y
 * queda en la auditoría.
 */
export async function contentChanged(
  ctx: PipelineContext,
  change: {
    entity: string;
    id: Id;
    operation: 'create' | 'update' | 'delete';
    userId: Id;
    diff?: Record<string, unknown>;
  },
): Promise<void> {
  const { entity, id, operation, userId, diff } = change;
  const bus = getAuthRuntime().eventBus();
  if (operation === 'delete') await bus.emit('content.deleted', { entity, id, userId });
  else await bus.emit('content.saved', { entity, id, operation, userId });
  recordAudit(ctx, {
    action: `content.${operation === 'create' ? 'created' : operation === 'update' ? 'updated' : 'deleted'}`,
    entity,
    entity_id: id,
    ...(diff ? { diff } : {}),
  });
}
