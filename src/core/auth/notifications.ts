import type { MailAdapter } from '@core/adapters/mail/types';
import type { EventBus } from '@core/events/bus';
import type { DomainEvents } from '@core/events/types';
import type { AuditSink } from '@core/http/steps/audit';

/**
 * Avisos de seguridad (RNF-06, ADR-0002 §1.1):
 * - Dispositivo nuevo (en 90 días) y cambio de contraseña se emiten como eventos hacia
 *   `MailAdapter` (hoy `NullMailAdapter`) y quedan registrados en `audit_log`.
 */
export interface SecurityNotificationDeps {
  mail: MailAdapter | (() => MailAdapter);
  auditSink: AuditSink | (() => AuditSink);
  log?: (message: string, error?: unknown) => void;
}

export function subscribeSecurityNotifications(
  bus: EventBus<DomainEvents>,
  {
    mail,
    auditSink,
    log = (message, error) => console.error(message, error),
  }: SecurityNotificationDeps,
): () => void {
  const resolveMail = () => (typeof mail === 'function' ? mail() : mail);
  const resolveSink = () => (typeof auditSink === 'function' ? auditSink() : auditSink);

  const onNewDevice = async ({
    userId,
    email,
    uaSummary,
    ipHash,
    at,
  }: DomainEvents['auth.new_device']) => {
    try {
      await resolveMail().send({
        to: email,
        subject: 'Nuevo inicio de sesión en el panel de A-49',
        text: `Se ha iniciado sesión desde un dispositivo nuevo (${uaSummary}) el ${at.toISOString()}.`,
      });
    } catch (error) {
      log('[auth] error al enviar aviso de dispositivo nuevo', error);
    }
    try {
      await resolveSink().record({
        action: 'auth.new_device',
        entity: 'sessions',
        entity_id: userId,
        diff: { uaSummary },
        user_id: userId,
        ip_hash: ipHash,
        at,
      });
    } catch (error) {
      log('[auth] error al auditar dispositivo nuevo', error);
    }
  };

  const onPasswordChanged = async ({
    userId,
    email,
    reason,
    ipHash,
    at,
  }: DomainEvents['auth.password_changed']) => {
    try {
      await resolveMail().send({
        to: email,
        subject: 'Cambio de contraseña en el panel de A-49',
        text: `La contraseña de tu cuenta se ha actualizado (${reason}) el ${at.toISOString()}.`,
      });
    } catch (error) {
      log('[auth] error al enviar aviso de cambio de contraseña', error);
    }
    try {
      await resolveSink().record({
        action: 'auth.password_changed',
        entity: 'users',
        entity_id: userId,
        diff: { reason },
        user_id: userId,
        ip_hash: ipHash,
        at,
      });
    } catch (error) {
      log('[auth] error al auditar cambio de contraseña', error);
    }
  };

  const unsubscribers = [
    bus.on('auth.new_device', onNewDevice),
    bus.on('auth.password_changed', onPasswordChanged),
  ];
  return () => unsubscribers.forEach((u) => u());
}
