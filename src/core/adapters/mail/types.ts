/**
 * Correo saliente (Adapter, diseño 4.4). Hoy no hay dominio: se usa `NullMailAdapter` y
 * `capabilities.mail` es `false` (ADR-0002 §1.1). Cuando haya dominio, se añade el adaptador
 * de Resend sin tocar los módulos.
 */
export interface MailMessage {
  to: string | readonly string[];
  subject: string;
  text: string;
  html?: string;
  replyTo?: string;
  /** Cabeceras extra (p. ej., `List-Unsubscribe` de la newsletter, RFC 8058). */
  headers?: Readonly<Record<string, string>>;
}

export interface MailResult {
  /** `false` si el adaptador no envía (nulo) o el proveedor lo rechaza. */
  delivered: boolean;
  id?: string;
}

export interface MailAdapter {
  send(message: MailMessage): Promise<MailResult>;
}
