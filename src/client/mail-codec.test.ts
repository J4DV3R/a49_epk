import { describe, expect, it } from 'vitest';
import { decodeMail, encodeMail } from './mail-codec';

// Dirección de ejemplo: la real solo está en la configuración del sitio.
const ADDRESS = 'banda.ejemplo@example.com';

describe('encodeMail() / decodeMail()', () => {
  it('ida y vuelta', () => {
    expect(decodeMail(encodeMail(ADDRESS))).toBe(ADDRESS);
  });

  it('lo codificado no contiene la dirección, la "@" ni el usuario', () => {
    const encoded = encodeMail(ADDRESS);
    expect(encoded).not.toContain('@');
    expect(encoded).not.toContain('banda.ejemplo');
    expect(encoded).not.toContain('example');
    expect(encoded).toMatch(/^[A-Za-z0-9+/]+=*$/);
  });

  it('rechaza lo que no es una dirección', () => {
    expect(() => encodeMail('sin-arroba')).toThrow();
    expect(() => encodeMail('con espacio@example.com')).toThrow();
    expect(() => encodeMail('ñandú@example.com')).toThrow();
    expect(() => decodeMail(btoa('basura'))).toThrow();
  });
});
