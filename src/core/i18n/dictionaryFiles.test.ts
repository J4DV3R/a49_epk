// Claves repetidas dentro de un mismo archivo de textos. JSON.parse se queda con la última sin
// avisar, así que un texto aprobado podría quedar tapado por otro. Se lee el texto crudo.
import { describe, expect, it } from 'vitest';

/** Claves repetidas en un mismo objeto de un JSON, con su ruta (`es › ui.close`). */
function duplicateJsonKeys(raw: string): string[] {
  const duplicates: string[] = [];
  /** Un marco por objeto o lista abiertos: sus claves vistas y la ruta hasta él. */
  const stack: { keys: Set<string> | null; path: string[] }[] = [];
  let pendingKey: string | undefined;
  let expectKey = false;
  let i = 0;
  const readString = (): string => {
    let out = '';
    i++; // comilla de apertura
    while (i < raw.length && raw[i] !== '"') {
      if (raw[i] === '\\') {
        out += raw.slice(i, i + 2);
        i += 2;
      } else out += raw[i++];
    }
    i++; // comilla de cierre
    return JSON.parse(`"${out}"`) as string;
  };
  while (i < raw.length) {
    const c = raw[i] as string;
    const top = stack.at(-1);
    if (c === '"') {
      const value = readString();
      if (expectKey && top?.keys) {
        if (top.keys.has(value)) duplicates.push([...top.path, value].join(' › '));
        top.keys.add(value);
        pendingKey = value;
        expectKey = false;
      }
      continue;
    }
    if (c === '{' || c === '[') {
      const path = top ? [...top.path, ...(pendingKey === undefined ? [] : [pendingKey])] : [];
      stack.push({ keys: c === '{' ? new Set() : null, path });
      expectKey = c === '{';
      pendingKey = undefined;
    } else if (c === '}' || c === ']') {
      stack.pop();
      pendingKey = undefined;
    } else if (c === ',') {
      expectKey = Boolean(stack.at(-1)?.keys);
      pendingKey = undefined;
    }
    i++;
  }
  return duplicates;
}

const FILES = {
  ...import.meta.glob<string>('./{es,en}.json', { query: '?raw', import: 'default', eager: true }),
  ...import.meta.glob<string>('../../ui/i18n.json', {
    query: '?raw',
    import: 'default',
    eager: true,
  }),
  ...import.meta.glob<string>('../../modules/*/i18n.json', {
    query: '?raw',
    import: 'default',
    eager: true,
  }),
};

describe('duplicateJsonKeys()', () => {
  it('encuentra claves repetidas en el mismo objeto, a cualquier profundidad', () => {
    const raw = `{
      "es": { "ui.close": "Cerrar", "ui.open": "Abrir", "ui.close": "Cierra" },
      "en": { "ui.close": "Close" },
      "es": {}
    }`;
    expect(duplicateJsonKeys(raw)).toEqual(['es › ui.close', 'es']);
  });

  it('no confunde valores con claves ni claves iguales en objetos distintos', () => {
    const raw = `{
      "es": { "ui.a": "ui.b", "ui.b": "x, \\"ui.a\\": y", "lista": ["ui.a", { "ui.a": "1" }] },
      "en": { "ui.a": "A" }
    }`;
    expect(duplicateJsonKeys(raw)).toEqual([]);
  });
});

describe('archivos de textos de la web', () => {
  it('se leen los diccionarios del núcleo', () => {
    expect(Object.keys(FILES)).toEqual(expect.arrayContaining(['./es.json', './en.json']));
  });

  it('ningún i18n.json repite una clave', () => {
    for (const [file, raw] of Object.entries(FILES)) {
      expect(duplicateJsonKeys(raw), file).toEqual([]);
    }
  });
});
