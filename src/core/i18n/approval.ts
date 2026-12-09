import type { Dictionary } from './index';
import { DEFAULT_LOCALE, LOCALES, type Locale } from './locales';

/**
 * Aprobación de textos (ADR-0002 §1.3, ADR-0003 §5, RNF-14).
 *
 * - **Español**: un texto que se publica debe tener fuente (aparece literal en `docs/fuentes.md`
 *   §1-§6: dossier, web actual, carteles o usuario) o estar aprobado por el usuario en
 *   `docs/textos-pendientes.md` (`aprobado USR AAAA-MM-DD`) con el mismo texto.
 * - **Inglés**: lo escribe la banda. Solo vale si aparece literal en la sección de textos en
 *   inglés de la banda de `docs/fuentes.md` (un apartado cuyo título diga "en inglés"). Una fila
 *   de `textos-pendientes.md` nunca lo aprueba, ni tampoco coincidir con un literal en español.
 *
 * Estas funciones son puras; el test `approval.test.ts` las aplica a los archivos reales y, con
 * `RELEASE=1` (integración en `main`), falla si algún texto en uso no cumple.
 */

/** Fila de `docs/textos-pendientes.md` (propuestas en español). */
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

/** Literales de `docs/fuentes.md` por idioma. */
export type SourceLiterals = Readonly<Record<Locale, ReadonlySet<string>>>;

/** Apartados de `docs/fuentes.md` con textos en español que se pueden publicar. */
const SPANISH_SECTIONS = new Set(['1', '2', '3', '4', '5', '6']);
const HEADING = /^(#{1,6})\s+(.*)$/;
const ENGLISH_HEADING = /\ben inglés\b/i;

/**
 * Literales de `docs/fuentes.md`: solo lo que va entre comillas de código (`` `texto` ``) y las
 * citas (`> texto`), normalizados con `normalizeText`. Nada de títulos, cabeceras ni celdas
 * sueltas de tablas.
 * - `es`: los de §1 a §6 (§7 "Datos que no existen" y §8 "Dudas" no son fuente).
 * - `en`: solo los del apartado de textos en inglés de la banda (título con "en inglés").
 */
export function sourceLiterals(markdown: string): SourceLiterals {
  const literals: Record<Locale, Set<string>> = { es: new Set(), en: new Set() };
  let topSection: string | undefined;
  /** Nivel del título del apartado en inglés en el que estamos, si estamos en uno. */
  let englishLevel: number | undefined;
  let inFence = false;
  for (const line of markdown.split(/\r?\n/)) {
    if (/^\s*(```|~~~)/.test(line)) {
      inFence = !inFence;
      continue;
    }
    const heading = inFence ? null : HEADING.exec(line);
    if (heading) {
      const level = (heading[1] as string).length;
      const title = heading[2] as string;
      if (englishLevel !== undefined && level <= englishLevel) englishLevel = undefined;
      if (level === 2) topSection = /^(\d+)\./.exec(title)?.[1];
      if (englishLevel === undefined && ENGLISH_HEADING.test(title)) englishLevel = level;
      continue;
    }
    const locale: Locale | undefined =
      englishLevel !== undefined
        ? 'en'
        : topSection !== undefined && SPANISH_SECTIONS.has(topSection)
          ? 'es'
          : undefined;
    if (!locale) continue;
    const add = (text: string) => {
      const normalized = normalizeText(text);
      if (normalized) literals[locale].add(normalized);
    };
    const quote = /^\s*>\s?(.*)$/.exec(line);
    if (quote) add(quote[1] as string);
    else for (const [, code] of line.matchAll(/`([^`]+)`/g)) add(code as string);
  }
  return literals;
}

const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const visible = (text: string) => text.replace(/\s/g, '').length;

/** Parte fija mínima de un texto con huecos: 10 caracteres y la mitad del literal que encaja. */
const MIN_FIXED = 10;

/**
 * ¿Tiene fuente el texto? Coincide entero con un literal. Si lleva huecos `{nombre}`, basta con que
 * un literal encaje rellenándolos y que la parte fija sea significativa: al menos 10 caracteres y
 * al menos la mitad del literal (`Ver el cartel del concierto en {venue}` encaja con `Ver el cartel
 * del concierto en Fun Club`; `{x} de A-49` no vale para `Marina, voz de A-49`).
 */
export function hasSource(text: string, literals: ReadonlySet<string>): boolean {
  const normalized = normalizeText(text);
  if (literals.has(normalized)) return true;
  const fixed = normalized.split(/\{[a-zA-Z]\w*\}/);
  if (fixed.length === 1) return false;
  const fixedLength = visible(fixed.join(''));
  if (fixedLength < MIN_FIXED) return false;
  const pattern = new RegExp(`^${fixed.map(escapeRegExp).join('.+?')}$`, 'u');
  for (const literal of literals) {
    if (fixedLength * 2 >= visible(literal) && pattern.test(literal)) return true;
  }
  return false;
}

export type ApprovalProblem =
  'pendiente' | 'rechazado' | 'sin registrar' | 'texto distinto' | 'inglés sin fuente de la banda';

export interface ApprovalIssue {
  locale: Locale;
  key: string;
  text: string;
  problem: ApprovalProblem;
}

/**
 * Textos en uso que no se pueden publicar.
 * - En español, un texto con fuente literal siempre vale; si no la tiene, debe estar aprobado en
 *   `docs/textos-pendientes.md` e idéntico al de la fila (si el usuario lo cambia, se cambia en los
 *   dos sitios).
 * - En inglés, solo vale el literal de la sección de textos en inglés de la banda: ni las filas de
 *   textos pendientes ni los literales en español lo aprueban.
 */
export function findUnapproved(
  dictionaries: Readonly<Record<Locale, Dictionary>>,
  pending: readonly PendingText[],
  literals: SourceLiterals,
): ApprovalIssue[] {
  const rows = new Map(pending.map((row) => [row.key, row]));
  const issues: ApprovalIssue[] = [];
  for (const locale of LOCALES) {
    for (const [key, text] of Object.entries(dictionaries[locale])) {
      if (hasSource(text, literals[locale])) continue;
      let problem: ApprovalProblem | undefined;
      if (locale !== DEFAULT_LOCALE) problem = 'inglés sin fuente de la banda';
      else {
        const row = rows.get(key);
        if (!row) problem = 'sin registrar';
        else if (row.status === 'rechazado') problem = 'rechazado';
        else if (!APPROVED_STATUS.test(row.status)) problem = 'pendiente';
        else if (normalizeText(row.text) !== normalizeText(text)) problem = 'texto distinto';
      }
      if (problem) issues.push({ locale, key, text, problem });
    }
  }
  return issues;
}
