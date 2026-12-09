import { afterEach, describe, expect, it } from 'vitest';
import {
  createMailAdapter,
  getMailAdapter,
  MemoryMailAdapter,
  NullMailAdapter,
  setMailAdapter,
} from './index';

const message = {
  to: ['ana@example.test', 'luis@example.test'],
  subject: 'Nueva fecha',
  text: 'Mensaje privado de Ana',
};

describe('correo', () => {
  afterEach(() => setMailAdapter(undefined));

  it('el adaptador nulo no envía y no deja datos personales en el log', async () => {
    const logs: string[] = [];
    const adapter = new NullMailAdapter((line) => logs.push(line));
    expect(await adapter.send(message)).toEqual({ delivered: false });
    expect(logs).toEqual([
      '[mail] no enviado (correo desactivado): "Nueva fecha" a 2 destinatario(s)',
    ]);
    expect(logs.join()).not.toMatch(/example\.test|privado/);
  });

  it('el adaptador en memoria guarda los mensajes para las pruebas', async () => {
    const adapter = new MemoryMailAdapter();
    expect(await adapter.send(message)).toEqual({ delivered: true, id: 'memory-1' });
    expect(adapter.sent).toEqual([message]);
    adapter.clear();
    expect(adapter.sent).toEqual([]);
  });

  it('con mail = false se usa el nulo; con mail = true falla claro hasta que haya Resend', () => {
    expect(createMailAdapter({ mail: false })).toBeInstanceOf(NullMailAdapter);
    expect(() => createMailAdapter({ mail: true })).toThrow(/Resend/);
  });

  it('hoy (sin variables de correo) el adaptador del servidor es el nulo, y se puede sustituir', () => {
    expect(getMailAdapter()).toBeInstanceOf(NullMailAdapter);
    const memory = new MemoryMailAdapter();
    setMailAdapter(memory);
    expect(getMailAdapter()).toBe(memory);
  });
});
