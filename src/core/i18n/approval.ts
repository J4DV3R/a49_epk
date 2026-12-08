import type { Dictionary } from './index';
import { DEFAULT_LOCALE, LOCALES, type Locale } from './locales';

/**
 * Aprobación de textos (ADR-0002 §1.3, RNF-14). Un texto que se publica debe:
 * - tener fuente: aparece literal en `docs/fuentes.md` (dossier, web actual, cartel o usuario), o
 * - estar aprobado por el usuario en `docs/textos-pendientes.md` (`aprobado USR AAAA-MM-DD`).
 *
 * Estas funciones son puras; el test `approval.test.ts` las aplica a los archivos reales y, con
 * `RELEASE=1` (integración en `main`), falla si algún texto en uso no cumple.
 */

/** Fila de `docs/textos-pendientes.md`. */
export interface PendingText {
  /** Sección del WP (`WP5 · Portada de una página`). */
  section: string;
  key: string;
  file: string;
  text: string;
  use: string;
  status: string;
}

export const APPROVED_STATUS = /^aprobado USR \d{4}-\d{2}-\d{2}$/;
const KNOWN_STATUS = /^(?:pendiente|rechazado|aprobado USR \d{4}-\d{2}-\d{2})$/;

const stripCode = (cell: string) => cell.trim().replace(/^`(.*)`$/s, '$1');

function tableCells(line: string): string[] {
  return line
    .trim()
    .replace(/^\||\|$/g, '')
    .split('|')
    .map((cell) => cell.trim());
}

/** Filas de las tablas de `docs/textos-pendientes.md` (las que empiezan por "Clave i18n"). */
export function parsePendingTexts(markdown: string): PendingText[] {
  const rows: PendingText[] = [];
  let section = '';
  let inTable = false;
  for (const line of markdown.split(/\r?\n/)) {
    if (line.startsWith('## ')) {
      section = line.slice(3).trim();
      inTable = false;
      continue;
    }
    if (!line.trim().startsWith('|')) {
      inTable = false;
      continue;
    }
    const cells = tableCells(line);
    if (cells[0] === 'Clave i18n') {
      inTable = true;
      continue;
    }
    if (!inTable || cells.every((cell) => /^:?-+:?$/.test(cell))) continue;
    const [key = '', file = '', text = '', use = '', status = ''] = cells;
    rows.push({
      section,
      key: stripCode(key),
      file: stripCode(file),
      text: stripCode(text),
      use,
      status: stripCode(status),
    });
  }
  return rows;
}

/** Errores de forma de `docs/textos-pendientes.md`: estados desconocidos y claves repetidas. */
export function pendingTextErrors(rows: readonly PendingText[]): string[] {
  const errors: string[] = [];
  const seen = new Set<string>();
  for (const row of rows) {
    if (!row.key) errors.push(`${row.section}: fila sin clave`);
    if (!KNOWN_STATUS.test(row.status)) {
      errors.push(`${row.section}: estado no válido "${row.status}" en "${row.key}"`);
    }
    if (seen.has(row.key)) errors.push(`Clave repetida en textos pendientes: "${row.key}"`);
    seen.add(row.key);
  }
  return errors;
}

/** Normaliza un texto para compararlo: saltos (`⏎`, `<br>`, `\n`) y espacios repetidos a un espacio. */
export function normalizeText(text: string): string {
  return text
    .replace(/⏎|<br\s*\/?>|\r?\n/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Literales de `docs/fuentes.md`: lo que va entre comillas de código (`` `texto` ``), las citas
 * (`> texto`) y las celdas de las tablas. Normalizados con `normalizeText`.
 */
export function sourceLiterals(markdown: string): Set<string> {
  const literals = new Set<string>();
  const add = (text: string) => {
    const normalized = normalizeText(text);
    if (normalized) literals.add(normalized);
  };
  for (const line of markdown.split(/\r?\n/)) {
    for (const [, code] of line.matchAll(/`([^`]+)`/g)) add(code as string);
    const quote = /^\s*>\s?(.*)$/.exec(line);
    if (quote) add(quote[1] as string);
    if (line.trim().startsWith('|')) tableCells(line).forEach(add);
  }
  return literals;
}

const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * ¿Tiene fuente el texto? Coincide entero con un literal de `docs/fuentes.md`. Si lleva huecos
 * `{nombre}`, basta con que algún literal encaje rellenándolos (`Ver el cartel del concierto en
 * {venue}` encaja con `Ver el cartel del concierto en Fun Club`).
 */
export function hasSource(text: string, literals: ReadonlySet<string>): boolean {
  const normalized = normalizeText(text);
  if (literals.has(normalized)) return true;
  const fixed = normalized.split(/\{[a-zA-Z]\w*\}/);
  // Sin huecos no hay más que comparar; con solo huecos ("{a} {b}") encajaría con cualquier cosa.
  if (fixed.length === 1 || fixed.join('').replace(/\s/g, '').length < 3) return false;
  const pattern = new RegExp(`^${fixed.map(escapeRegExp).join('.+?')}$`, 'u');
  for (const literal of literals) if (pattern.test(literal)) return true;
  return false;
}

export type ApprovalProblem = 'pendiente' | 'rechazado' | 'sin registrar' | 'texto distinto';

export interface ApprovalIssue {
  locale: Locale;
  key: string;
  text: string;
  problem: ApprovalProblem;
}

/**
 * Textos en uso que no se pueden publicar. Un texto con fuente literal siempre vale. Si no la
 * tiene, debe estar aprobado en `docs/textos-pendientes.md` y, en español, ser idéntico al de la
 * fila (si el usuario lo cambia, se cambia en los dos sitios).
 */
export function findUnapproved(
  dictionaries: Readonly<Record<Locale, Dictionary>>,
  pending: readonly PendingText[],
  literals: ReadonlySet<string>,
): ApprovalIssue[] {
  const rows = new Map(pending.map((row) => [row.key, row]));
  const issues: ApprovalIssue[] = [];
  for (const locale of LOCALES) {
    for (const [key, text] of Object.entries(dictionaries[locale])) {
      if (hasSource(text, literals)) continue;
      const row = rows.get(key);
      let problem: ApprovalProblem | undefined;
      if (!row) problem = 'sin registrar';
      else if (row.status === 'rechazado') problem = 'rechazado';
      else if (!APPROVED_STATUS.test(row.status)) problem = 'pendiente';
      else if (locale === DEFAULT_LOCALE && normalizeText(row.text) !== normalizeText(text)) {
        problem = 'texto distinto';
      }
      if (problem) issues.push({ locale, key, text, problem });
    }
  }
  return issues;
}
