import type { MailAdapter, MailMessage, MailResult } from './types';

/**
 * Correo nulo (Null Object, ADR-0002 §1.1): no envía nada y deja constancia en el log.
 * No escribe direcciones ni contenido en el log (datos personales): solo el asunto y el número
 * de destinatarios.
 */
export class NullMailAdapter implements MailAdapter {
  constructor(private readonly log: (message: string) => void = (m) => console.info(m)) {}

  async send(message: MailMessage): Promise<MailResult> {
    const recipients = typeof message.to === 'string' ? 1 : message.to.length;
    this.log(
      `[mail] no enviado (correo desactivado): "${message.subject}" a ${recipients} destinatario(s)`,
    );
    return { delivered: false };
  }
}
