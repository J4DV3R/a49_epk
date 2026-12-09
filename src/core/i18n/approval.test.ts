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
# Fuentes

## Cómo leer este documento
| \`WEB:n\` | \`git show main:index.html\` |

## 2. Textos por sección

### 2.3 Seis formas (\`#seis\`)
- **Título** (WEB:370): \`Seis formas de⏎entender la música\`
  > A-49 reúne seis sensibilidades distintas.

| Texto | Uso | Fuente |
|---|---|---|
| \`Ver el cartel del concierto en Fun Club\` / \`… en Sala Malandar\` | aria-label | WEB:445 |
| Marina | Voz | WEB:406 |
| 1 | Marina | \`Marina, voz de A-49\` |

### 2.11 Textos en inglés de la banda (USR 2026-12-20)
| Clave | Texto |
|---|---|
| ui.close | \`Close\` |
| ui.poster | \`See the poster of the gig at Fun Club\` |

> We are A-49.

### 2.12 Volvemos al español
- \`Cerrar\`

## 7. Datos que NO existen todavía
- \`Texto que no existe\`

## 8. Dudas
> Una duda del verificador.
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

  it('en español: código y citas de §1 a §6', () => {
    expect([...literals.es]).toEqual([
      'Seis formas de entender la música',
      'A-49 reúne seis sensibilidades distintas.',
      'Ver el cartel del concierto en Fun Club',
      '… en Sala Malandar',
      'Marina, voz de A-49',
      'Cerrar',
    ]);
    expect(hasSource('Seis formas de\nentender la música', literals.es)).toBe(true);
    expect(hasSource('A-49 reúne seis sensibilidades distintas.', literals.es)).toBe(true);
    expect(hasSource('Seis formas', literals.es)).toBe(false);
  });

  it('sin títulos, cabeceras, celdas sueltas de tablas ni §7 y §8', () => {
    for (const text of [
      'Marina',
      'Voz',
      'Texto',
      '#seis',
      'WEB:n',
      'Texto que no existe',
      'Una duda del verificador.',
    ]) {
      expect(hasSource(text, literals.es), text).toBe(false);
    }
  });

  it('en inglés: solo el apartado de textos en inglés de la banda', () => {
    expect([...literals.en]).toEqual([
      'Close',
      'See the poster of the gig at Fun Club',
      'We are A-49.',
    ]);
    expect(hasSource('Close', literals.es)).toBe(false);
    expect(hasSource('Cerrar', literals.en)).toBe(false);
  });

  it('un texto con huecos vale si algún literal encaja y la parte fija es significativa', () => {
    expect(hasSource('Ver el cartel del concierto en {venue}', literals.es)).toBe(true);
    expect(hasSource('See the poster of the gig at {venue}', literals.en)).toBe(true);
    expect(hasSource('Ver el cartel en {venue}', literals.es)).toBe(false);
    expect(hasSource('{a} {b}', literals.es)).toBe(false);
    // Parte fija corta: encajaría con cualquier "<algo> de A-49".
    expect(hasSource('{x} de A-49', literals.es)).toBe(false);
    expect(hasSource('{name}, {role} de A-49', literals.es)).toBe(false);
    // Parte fija larga pero menos de la mitad del literal.
    expect(hasSource('Seis formas {x}', literals.es)).toBe(false);
  });
});

describe('findUnapproved()', () => {
  const literals = sourceLiterals(FUENTES);
  const pending = parsePendingTexts(PENDIENTES);
  const check = (es: Record<string, string>, en: Record<string, string> = {}) =>
    findUnapproved({ es, en }, pending, literals).map((i) => `${i.locale}:${i.key}:${i.problem}`);

  it('vale un texto con fuente aunque no esté registrado', () => {
    expect(check({ 'ui.marinaAlt': 'Marina, voz de A-49' })).toEqual([]);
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

  it('el inglés solo vale con fuente de la banda: nunca por una fila aprobada ni por el español', () => {
    expect(
      check(
        {},
        {
          'ui.notFound.title': 'Page not found',
          'ui.x': 'Hello',
          'ui.cerrar': 'Cerrar',
          'ui.close': 'Close',
          'ui.poster': 'See the poster of the gig at {venue}',
        },
      ),
    ).toEqual([
      'en:ui.notFound.title:inglés sin fuente de la banda',
      'en:ui.x:inglés sin fuente de la banda',
      'en:ui.cerrar:inglés sin fuente de la banda',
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
