import type { Id } from '@core/domain/types';

/**
 * Eventos de dominio del servidor (Observer, diseño 4.4). Al guardar contenido se emite
 * `content.saved`; los suscriptores publican (deploy hook), auditan o avisan sin que el
 * repositorio los conozca.
 */
export interface DomainEvents {
  /** Alta o modificación de un registro de contenido. `entity` = nombre de la tabla. */
  'content.saved': {
    entity: string;
    id: Id;
    operation: 'create' | 'update';
    userId?: Id | null;
  };
  'content.deleted': { entity: string; id: Id; userId?: Id | null };
  /** Una noticia pasa a publicada (la newsletter puede avisar, WP8). */
  'news.published': { id: Id; slug: string; userId?: Id | null };
  /** Petición de publicar la web (por cambios, botón "Publicar ahora" o cron). */
  'publish.requested': { reason: 'content' | 'manual' | 'cron'; userId?: Id | null };
  /**
   * El panel hizo un commit `media:` en la rama publicada. Ese commit ya despliega la web con
   * el contenido actual, así que cuenta como publicación (ADR-0002 §1.2, alternativa sin
   * `ignoreCommand`).
   */
  'media.committed': { path: string; commit?: string | undefined; userId?: Id | null };
  /** Inicio de sesión con 2FA desde un dispositivo no visto en 90 días (RNF-06). */
  'auth.new_device': {
    userId: Id;
    email: string;
    uaSummary: string;
    ipHash: string | null;
    at: Date;
  };
  /** Cambio o restablecimiento de contraseña de una cuenta del panel (RNF-06). */
  'auth.password_changed': {
    userId: Id;
    email: string;
    reason: 'admin_reset' | 'password_change';
    ipHash: string | null;
    at: Date;
  };
}

export type DomainEventName = keyof DomainEvents;

export const DOMAIN_EVENTS = [
  'content.saved',
  'content.deleted',
  'news.published',
  'publish.requested',
  'media.committed',
  'auth.new_device',
  'auth.password_changed',
] as const satisfies readonly DomainEventName[];

export function isDomainEventName(value: string): value is DomainEventName {
  return (DOMAIN_EVENTS as readonly string[]).includes(value);
}
