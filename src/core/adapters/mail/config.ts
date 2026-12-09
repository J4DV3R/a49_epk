import { MAIL_FROM, MAIL_TO } from 'astro:env/server';
import { hasCapabilitiesOverride } from '../../capabilities';

/**
 * Direcciones de envío del servidor (`astro:env/server`). Nunca se exponen en el código
 * cliente ni en el HTML; en pruebas se pueden fijar con `setMailAddressesOverride`.
 */
export interface MailAddresses {
  from: string;
  to: string;
}

let override: MailAddresses | undefined;

export function getMailAddresses(): MailAddresses | null {
  if (override) return override;
  if (MAIL_FROM && MAIL_TO) return { from: MAIL_FROM, to: MAIL_TO };
  if (hasCapabilitiesOverride()) {
    return { from: 'no-reply@a49.test', to: 'contacto@a49.test' };
  }
  return null;
}

export function setMailAddressesOverride(next: MailAddresses | undefined): void {
  override = next;
}
