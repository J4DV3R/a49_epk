import { MAIL_FROM, MAIL_TO, RESEND_API_KEY } from 'astro:env/server';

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
