import { MAIL_FROM, MAIL_TO, PUBLIC_FORMS_ENABLED, RESEND_API_KEY } from 'astro:env/server';
import { parsePublicFormsEnabled } from './http/backendGate';

/**
 * Capacidades del despliegue (Specification, ADR-0002 §1.1). Las consultan los `isVisible()`
 * de los módulos: con `mail = false` se ocultan la newsletter y los formularios de contacto
 * y contratación, pero siguen visibles "Ver correo" y las redes.
 *
 * Hoy `mail` es `false`: las variables de correo no se definen hasta que haya dominio y
 * adaptador de Resend (WP3 conecta aquí la elección del adaptador).
 */
export interface Capabilities {
  mail: boolean;
}

export interface CapabilityEnv {
  RESEND_API_KEY?: string | undefined;
  MAIL_FROM?: string | undefined;
  MAIL_TO?: string | undefined;
}

export function computeCapabilities(env: CapabilityEnv): Capabilities {
  return {
    mail: Boolean(env.RESEND_API_KEY && env.MAIL_FROM && env.MAIL_TO),
  };
}

export const capabilities: Capabilities = computeCapabilities({
  RESEND_API_KEY,
  MAIL_FROM,
  MAIL_TO,
});

let override: Capabilities | undefined;

/** Capacidades efectivas en runtime (permite conmutarlas en pruebas sin tocar el entorno). */
export function getCapabilities(): Capabilities {
  return override ?? capabilities;
}

/** Sustituye las capacidades en pruebas (`undefined` las restablece). */
export function setCapabilitiesOverride(next: Capabilities | undefined): void {
  override = next;
}

export function hasCapabilitiesOverride(): boolean {
  return override !== undefined;
}

let formsFlag: boolean | undefined;
let formsOverride: boolean | undefined;

/**
 * ¿Se muestran los formularios públicos (contacto, contratación, newsletter)? Necesitan el
 * correo (`capabilities.mail`) y además `PUBLIC_FORMS_ENABLED=true`, que es independiente del
 * panel. En pruebas, un override de capacidades sin `setPublicFormsOverride` los da por
 * encendidos, para que solo dependan de `mail`.
 */
export function publicFormsEnabled(): boolean {
  if (!getCapabilities().mail) return false;
  if (formsOverride !== undefined) return formsOverride;
  if (override !== undefined) return true;
  return (formsFlag ??= parsePublicFormsEnabled(PUBLIC_FORMS_ENABLED));
}

/** Sustituye en pruebas el interruptor de los formularios públicos (`undefined` lo restablece). */
export function setPublicFormsOverride(next: boolean | undefined): void {
  formsOverride = next;
}
