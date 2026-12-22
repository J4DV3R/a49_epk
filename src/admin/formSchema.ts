import type { z } from 'astro/zod';
import { fieldsFromSchema, valueAt, type FieldSpec } from '@ui/form/fields';

/**
 * Adaptación de esquemas Zod de módulos para el formulario genérico del panel (`SchemaForm`).
 * Cualquier campo nuevo añadido al `schema.ts` de un módulo aparece automáticamente aquí sin
 * editar el panel (WP7).
 */
export const DEFAULT_ADMIN_OMIT = ['id', 'created_at', 'updated_at'] as const;

export function moduleFields(schema: z.ZodType, extraOmit: readonly string[] = []): FieldSpec[] {
  return fieldsFromSchema(schema, { omit: [...DEFAULT_ADMIN_OMIT, ...extraOmit] });
}

export type FormValue = string | boolean;
export type FormValues = Record<string, FormValue>;

const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const ES_DATE_RE = /^(\d{2})-(\d{2})-(\d{4})$/;

function isDateField(spec: FieldSpec): boolean {
  return spec.kind === 'date' || spec.name === 'date' || spec.name === 'published_on';
}

function isoToDisplayDate(raw: unknown): string {
  if (raw instanceof Date) {
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${pad(raw.getUTCDate())}-${pad(raw.getUTCMonth() + 1)}-${raw.getUTCFullYear()}`;
  }
  const text = String(raw).slice(0, 10);
  const match = ISO_DATE_RE.exec(text);
  if (!match) return text;
  return `${match[3]}-${match[2]}-${match[1]}`;
}

function displayDateToIso(trimmed: string): string {
  const match = ES_DATE_RE.exec(trimmed);
  if (!match) return trimmed;
  return `${match[3]}-${match[2]}-${match[1]}`;
}

function formatFieldValue(spec: FieldSpec, raw: unknown): FormValue {
  const current = raw ?? spec.defaultValue;
  if (spec.kind === 'checkbox') return Boolean(current);
  if (current === undefined || current === null) return '';
  if (spec.kind === 'list' && Array.isArray(current)) {
    return current.map(String).join('\n');
  }
  if (isDateField(spec)) {
    return isoToDisplayDate(current);
  }
  if (spec.kind === 'datetime') {
    const date = current instanceof Date ? current : new Date(String(current));
    if (Number.isNaN(date.getTime())) return String(current);
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
  }
  return String(current);
}

function fillValues(
  fields: readonly FieldSpec[],
  record: Record<string, unknown> | null,
  out: FormValues,
): void {
  for (const spec of fields) {
    if (spec.fields && (spec.kind === 'group' || spec.kind === 'localized')) {
      fillValues(spec.fields, record, out);
      continue;
    }
    const raw = record ? valueAt(record, spec.path) : undefined;
    out[spec.name] = formatFieldValue(spec, raw);
  }
}

export function payloadToFormValues(
  fields: readonly FieldSpec[],
  record: Record<string, unknown> | null = null,
): FormValues {
  const out: FormValues = {};
  fillValues(fields, record, out);
  return out;
}

function convertScalar(spec: FieldSpec, value: FormValue | undefined): unknown {
  if (spec.kind === 'checkbox') return Boolean(value);
  const text = typeof value === 'string' ? value : '';
  if (spec.kind === 'list') {
    const lines = text
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);
    if (lines.length === 0) return spec.required ? [] : null;
    return lines;
  }
  const trimmed = text.trim();
  if (!trimmed) return spec.required ? '' : null;
  if (isDateField(spec)) {
    return displayDateToIso(trimmed);
  }
  if (spec.kind === 'number') {
    const parsed = Number(trimmed);
    return Number.isFinite(parsed) ? parsed : trimmed;
  }
  if (spec.kind === 'datetime') {
    const date = new Date(trimmed);
    return Number.isNaN(date.getTime()) ? trimmed : date.toISOString();
  }
  return trimmed;
}

function buildObject(
  fields: readonly FieldSpec[],
  values: Readonly<FormValues>,
  record: Record<string, unknown> | null,
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const spec of fields) {
    const key = spec.path.at(-1);
    if (!key) continue;
    if (spec.kind === 'localized' && spec.fields) {
      const nested = buildObject(spec.fields, values, record);
      const nonEmpty = Object.fromEntries(
        Object.entries(nested).filter(([, v]) => typeof v === 'string' && v.trim() !== ''),
      );
      if (Object.keys(nonEmpty).length === 0) {
        if (spec.required) out[key] = { es: '' };
        else out[key] = null;
      } else {
        // Los idiomas que el formulario no enseña (`FORM_LOCALES`) se conservan como estaban.
        const stored = record ? valueAt(record, spec.path) : undefined;
        const hidden = Object.entries(stored ?? {}).filter(([locale]) => !(locale in nested));
        out[key] = { ...Object.fromEntries(hidden), ...nonEmpty };
      }
      continue;
    }
    if (spec.kind === 'group' && spec.fields) {
      out[key] = buildObject(spec.fields, values, record);
      continue;
    }
    out[key] = convertScalar(spec, values[spec.name]);
  }
  return out;
}

export function formValuesToPayload(
  fields: readonly FieldSpec[],
  values: Readonly<FormValues>,
  record: Record<string, unknown> | null = null,
): Record<string, unknown> {
  return buildObject(fields, values, record);
}

/**
 * Campos que han cambiado entre dos envíos del mismo formulario. Al editar se manda solo esto: así
 * no se pisa lo que otra persona haya guardado mientras tanto en los demás campos.
 */
export function changedFields(
  before: Readonly<Record<string, unknown>>,
  after: Readonly<Record<string, unknown>>,
): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(after).filter(
      ([key, value]) => JSON.stringify(value) !== JSON.stringify(before[key]),
    ),
  );
}
