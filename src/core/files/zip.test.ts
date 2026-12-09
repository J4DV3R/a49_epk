import { describe, expect, it } from 'vitest';
import { readZip } from './testing';
import { crc32, createZip } from './zip';

const text = (value: string) => new TextEncoder().encode(value);

describe('ZIP del kit de prensa', () => {
  it('calcula el CRC-32 estándar', () => {
    expect(crc32(text('hello'))).toBe(0x3610a686);
    expect(crc32(new Uint8Array())).toBe(0);
  });

  it('guarda las entradas con su nombre UTF-8, tamaño, CRC y contenido', () => {
    const zip = createZip([
      { name: 'a49-foto.webp', data: text('foto') },
      { name: 'a49-reseña.pdf', data: text('pdf') },
    ]);
    const entries = readZip(zip);
    expect(entries.map((e) => [e.name, e.size])).toEqual([
      ['a49-foto.webp', 4],
      ['a49-reseña.pdf', 3],
    ]);
    expect(entries[0]?.crc).toBe(crc32(text('foto')));
    expect(new TextDecoder().decode(entries[1]?.data)).toBe('pdf');
  });

  it('es reproducible y rechaza nombres repetidos o con ruta', () => {
    const entries = [{ name: 'a.txt', data: text('a') }];
    expect(createZip(entries)).toEqual(createZip(entries));
    expect(() => createZip([...entries, ...entries])).toThrow(/repetido/);
    expect(() => createZip([{ name: '/etc/a', data: text('') }])).toThrow(/no válido/);
    expect(() => createZip([{ name: 'a\\b', data: text('') }])).toThrow(/no válido/);
  });
});
