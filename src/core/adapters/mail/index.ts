import { capabilities, type Capabilities } from '../../capabilities';
import { NullMailAdapter } from './NullMailAdapter';
import type { MailAdapter } from './types';

export type { MailAdapter, MailMessage, MailResult } from './types';
export { NullMailAdapter } from './NullMailAdapter';
export { MemoryMailAdapter } from './MemoryMailAdapter';

/**
 * Elige el adaptador según las capacidades del despliegue (Strategy). Con `mail = false`,
 * el nulo. Con `mail = true` haría falta el adaptador de Resend, que no existe hasta que haya
 * dominio: se avisa con un error claro en lugar de perder mensajes en silencio.
 */
export function createMailAdapter(caps: Capabilities): MailAdapter {
  if (!caps.mail) return new NullMailAdapter();
  throw new Error(
    'capabilities.mail es true, pero aún no hay adaptador de correo real (Resend llega con el dominio, ADR-0002 §1.1).',
  );
}

let override: MailAdapter | undefined;
let instance: MailAdapter | undefined;

/** Adaptador del servidor, creado en el primer uso. */
export function getMailAdapter(): MailAdapter {
  if (override) return override;
  instance ??= createMailAdapter(capabilities);
  return instance;
}

/** Sustituye el adaptador (pruebas con `MemoryMailAdapter`). `undefined` lo restablece. */
export function setMailAdapter(adapter: MailAdapter | undefined): void {
  override = adapter;
}
