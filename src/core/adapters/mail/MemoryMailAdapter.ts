import type { MailAdapter, MailMessage, MailResult } from './types';

/** Correo en memoria para las pruebas: guarda los mensajes "enviados" para comprobarlos. */
export class MemoryMailAdapter implements MailAdapter {
  readonly sent: MailMessage[] = [];

  async send(message: MailMessage): Promise<MailResult> {
    this.sent.push(message);
    return { delivered: true, id: `memory-${this.sent.length}` };
  }

  clear(): void {
    this.sent.length = 0;
  }
}
