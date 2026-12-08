import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  findUnapproved,
  hasSource,
  normalizeText,
  parsePendingTexts,
  pendingTextErrors,
  sourceLiterals,
  type PendingText,
} from './approval';
import { allTexts } from './index';

const doc = (name: string) =>
  readFileSync(new URL(`../../../docs/${name}`, import.meta.url), 'utf8');

const FUENTES = `
## 2.3 Seis formas
- **Título** (WEB:370): \`Seis formas de⏎entender la música\`
  > A-49 reúne seis sensibilidades distintas.

| Texto | Uso | Fuente |
|---|---|---|
| \`Ver el cartel del concierto en Fun Club\` / \`… en Sala Malandar\` | aria-label | WEB:445 |
| Marina | Voz | WEB:406 |
`;

const PENDIENTES = `
# Textos nuevos

| Clave i18n | Archivo | Texto propuesto (ES) | Uso | Estado |
|---|---|---|---|---|

## WP5 · Portada de una página

| Clave i18n | Archivo | Texto propuesto (ES) | Uso | Estado |
|---|---|---|---|---|
| \`ui.notFound.title\` | \`src/ui/i18n.json\` | Página no encontrada | 404 | aprobado USR 2026-12-09 |
| \`ui.notFound.back\` | \`src/ui/i18n.json\` | Volver | 404 | pendiente |
| \`ui.old\` | \`src/ui/i18n.json\` | Viejo | 404 | rechazado |
`;

describe('parsePendingTexts()', () => {
  it('lee las filas de cada sección e ignora cabeceras y separadores', () => {
    const rows = parsePendingTexts(PENDIENTES);
    expect(rows).toEqual([
      {
        section: 'WP5 · Portada de una página',
        key: 'ui.notFound.title',
        file: 'src/ui/i18n.json',
        text: 'Página no encontrada',
        use: '404',
        status: 'aprobado USR 2026-12-09',
      },
      expect.objectContaining({ key: 'ui.notFound.back', status: 'pendiente' }),
      expect.objectContaining({ key: 'ui.old', status: 'rechazado' }),
    ]);
  });

  it('pendingTextErrors detecta estados desconocidos y claves repetidas', () => {
    const row: PendingText = {
      section: 'WP1',
      key: 'ui.a',
      file: 'x',
      text: 'A',
      use: '',
      status: 'aprobado',
    };
    expect(pendingTextErrors([row, { ...row, status: 'pendiente' }])).toEqual([
      'WP1: estado no válido "aprobado" en "ui.a"',
      'Clave repetida en textos pendientes: "ui.a"',
    ]);
  });
});

describe('literales con fuente', () => {
  const literals = sourceLiterals(FUENTES);

  it('normalizeText iguala ⏎, <br> y saltos de línea', () => {
    expect(normalizeText('Seis formas de⏎entender la música')).toBe(
      'Seis formas de entender la música',
    );
    expect(normalizeText('Seis formas de<br>entender  la música\n')).toBe(
      'Seis formas de entender la música',
    );
  });

  it('reconoce código, citas y celdas de tabla', () => {
    expect(hasSource('Seis formas de\nentender la música', literals)).toBe(true);
    expect(hasSource('A-49 reúne seis sensibilidades distintas.', literals)).toBe(true);
    expect(hasSource('Marina', literals)).toBe(true);
    expect(hasSource('Seis formas', literals)).toBe(false);
  });

  it('un texto con huecos vale si algún literal encaja', () => {
    expect(hasSource('Ver el cartel del concierto en {venue}', literals)).toBe(true);
    expect(hasSource('Ver el cartel en {venue}', literals)).toBe(false);
    expect(hasSource('{a} {b}', literals)).toBe(false);
  });
});

describe('findUnapproved()', () => {
  const literals = sourceLiterals(FUENTES);
  const pending = parsePendingTexts(PENDIENTES);
  const check = (es: Record<string, string>, en: Record<string, string> = {}) =>
    findUnapproved({ es, en }, pending, literals).map((i) => `${i.locale}:${i.key}:${i.problem}`);

  it('vale un texto con fuente aunque no esté registrado', () => {
    expect(check({ 'ui.marina': 'Marina' })).toEqual([]);
  });

  it('vale un texto aprobado e idéntico al de la fila', () => {
    expect(check({ 'ui.notFound.title': 'Página no encontrada' })).toEqual([]);
  });

  it('falla con un texto pendiente, rechazado, sin registrar o cambiado', () => {
    expect(
      check({
        'ui.notFound.back': 'Volver',
        'ui.old': 'Viejo',
        'ui.nuevo': 'Texto inventado',
        'ui.notFound.title': 'Otra cosa',
      }),
    ).toEqual([
      'es:ui.notFound.back:pendiente',
      'es:ui.old:rechazado',
      'es:ui.nuevo:sin registrar',
      'es:ui.notFound.title:texto distinto',
    ]);
  });

  it('el inglés necesita fuente o aprobación (lo escribe la banda)', () => {
    expect(check({}, { 'ui.notFound.title': 'Page not found', 'ui.x': 'Hello' })).toEqual([
      'en:ui.x:sin registrar',
    ]);
  });
});

describe('textos de la web', () => {
  const pending = parsePendingTexts(doc('textos-pendientes.md'));
  const literals = sourceLiterals(doc('fuentes.md'));

  it('docs/textos-pendientes.md tiene una forma válida', () => {
    expect(pendingTextErrors(pending)).toEqual([]);
  });

  it('con RELEASE=1, todo texto en uso tiene fuente o está aprobado', () => {
    const issues = findUnapproved(allTexts(), pending, literals);
    if (process.env.RELEASE === '1') {
      expect(issues).toEqual([]);
    } else if (issues.length > 0) {
      console.warn(
        `Textos sin aprobar (bloquean la integración en main con RELEASE=1):\n${issues
          .map((i) => `  [${i.locale}] ${i.key}: ${i.problem}`)
          .join('\n')}`,
      );
    }
  });
});
