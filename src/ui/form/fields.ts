import { z } from 'astro/zod';
import { LOCALES, type Locale } from '@core/i18n/locales';

/**
 * FieldFactory (patrón Factory): convierte el esquema Zod de un módulo en la lista de campos de
 * su formulario, sin depender de cómo se pintan. La usan `FieldFactory.astro` (formularios
 * públicos, WP8) y el panel (islas, WP7). Un campo nuevo en el esquema aparece en el formulario
 * sin tocar nada más.
 *
 * El esquema se lee a través de su JSON Schema (`z.toJSONSchema`, API pública de Zod 4):
 * - texto → `text`; `.max()` de más de 200 o `.meta({ widget: 'textarea' })` → `textarea`;
 * - `z.email()` → `email`, `z.url()` → `url`, `z.date()` → `datetime`, `z.iso.date()` → `date`;
 * - `z.enum()` → `select`; `z.boolean()` → `checkbox`; números → `number` (entero, paso 1);
 * - listas de textos → `list` (una línea por elemento);
 * - `localized()` (`{ es, en? }`) → grupo `localized` con un campo por idioma editable
 *   (`FORM_LOCALES`; por ahora solo español);
 * - otros objetos → grupo.
 * `.meta({ widget: 'hidden' })` lo deja oculto. Lo que no se sabe pintar lanza un error.
 */

export type FieldKind =
  | 'text'
  | 'textarea'
  | 'email'
  | 'url'
  | 'number'
  | 'checkbox'
  | 'select'
  | 'date'
  | 'datetime'
  | 'list'
  | 'hidden'
  | 'group'
  | 'localized';

export interface FieldSpec {
  /** Nombre del control: la ruta con puntos (`title.es`). */
  name: string;
  /** Ruta dentro del objeto. */
  path: readonly string[];
  kind: FieldKind;
  required: boolean;
  /** Idioma del campo dentro de un grupo `localized`. */
  locale?: Locale;
  minLength?: number;
  maxLength?: number;
  min?: number;
  max?: number;
  step?: number;
  options?: readonly string[];
  defaultValue?: unknown;
  /** Campos de un grupo (`group` y `localized`). */
  fields?: readonly FieldSpec[];
}

export interface FieldOptions {
  /** Campos que no se piden (ids, marcas de tiempo…), por nombre de primer nivel. */
  omit?: readonly string[];
  /** Idiomas que se editan en los campos `{ es, en }`; por defecto, `FORM_LOCALES`. */
  locales?: readonly Locale[];
}

/**
 * Idiomas en que se editan los campos en dos idiomas (`localized()`). Por decisión del usuario
 * (2026-12-09), los formularios van solo en español: un campo `{ es, en }` se pide solo en `es`
 * y se pinta como un campo normal con su etiqueta. El inglés es opcional en el esquema, así que
 * no pedirlo no rompe la validación.
 *
 * Punto de extensión para editar también en inglés:
 * 1. añadir `'en'` aquí (o pasar `locales` a `fieldsFromSchema()` para un formulario concreto);
 * 2. dar a `<Field>` el texto de cada idioma con `FieldTexts.language` (en `FieldFactory.astro`,
 *    desde claves i18n nuevas que se apuntan en docs/textos-pendientes.md).
 * Con más de un idioma, `<Field>` pinta el grupo como un `<fieldset>` con un campo por idioma.
 */
export const FORM_LOCALES: readonly Locale[] = ['es'];

/** Longitud a partir de la cual un texto se pide en un área de varias líneas. */
export const TEXTAREA_FROM = 200;

type JsonSchema = {
  type?: string | string[];
  format?: string;
  enum?: unknown[];
  anyOf?: JsonSchema[];
  properties?: Record<string, JsonSchema>;
  required?: string[];
  items?: JsonSchema;
  minLength?: number;
  maxLength?: number;
  minimum?: number;
  maximum?: number;
  exclusiveMinimum?: number;
  exclusiveMaximum?: number;
  default?: unknown;
  const?: unknown;
  widget?: string;
};

function toJson(schema: z.ZodType): JsonSchema {
  return z.toJSONSchema(schema, {
    io: 'input',
    unrepresentable: 'any',
    override(ctx) {
      // Las fechas (Date) no existen en JSON Schema: se marcan como fecha y hora.
      if (ctx.zodSchema._zod.def.type === 'date') {
        ctx.jsonSchema.type = 'string';
        ctx.jsonSchema.format = 'date-time';
      }
    },
  }) as JsonSchema;
}

/** Quita `null` de un tipo que lo admite (`.nullable()`) y simplifica uniones de texto. */
function unwrapNullable(raw: JsonSchema): { node: JsonSchema; nullable: boolean } {
  if (Array.isArray(raw.type) && raw.type.includes('null')) {
    const types = raw.type.filter((type) => type !== 'null');
    return { node: { ...raw, type: types.length === 1 ? types[0] : types }, nullable: true };
  }
  if (!raw.anyOf) return { node: raw, nullable: false };

  const nonNull = raw.anyOf.filter((variant) => variant.type !== 'null');
  const hadNull = nonNull.length < raw.anyOf.length;
  if (nonNull.length === 1 && nonNull[0]) {
    const inner = unwrapNullable({
      ...nonNull[0],
      ...(raw.default !== undefined && { default: raw.default }),
    });
    return { node: inner.node, nullable: hadNull || inner.nullable };
  }

  const resolved = nonNull.map((v) => unwrapNullable(v));
  const nestedNull = resolved.some((r) => r.nullable);
  if (resolved.length > 0 && resolved.every((r) => r.node.type === 'string')) {
    const preferred =
      resolved.find((r) => r.node.format === 'date-time') ??
      resolved.find((r) => r.node.format === 'date') ??
      resolved[0];
    if (preferred) {
      return {
        node: {
          ...preferred.node,
          ...(raw.default !== undefined && { default: raw.default }),
          ...(raw.widget !== undefined && { widget: raw.widget }),
        },
        nullable: hadNull || nestedNull,
      };
    }
  }
  return { node: raw, nullable: hadNull || nestedNull };
}

function isLocalized(node: JsonSchema): boolean {
  const keys = Object.keys(node.properties ?? {});
  return (
    node.type === 'object' &&
    keys.length === LOCALES.length &&
    LOCALES.every((locale) => keys.includes(locale)) &&
    (node.required ?? []).length > 0
  );
}

function stringKind(node: JsonSchema): FieldKind {
  if (node.widget === 'textarea') return 'textarea';
  switch (node.format) {
    case 'email':
      return 'email';
    case 'uri':
      return 'url';
    case 'date-time':
      return 'datetime';
    case 'date':
      return 'date';
  }
  return (node.maxLength ?? 0) > TEXTAREA_FROM ? 'textarea' : 'text';
}

function describe(name: string, path: string[], raw: JsonSchema, required: boolean): FieldSpec {
  const { node, nullable } = unwrapNullable(raw);
  const base = {
    name,
    path,
    required: required && !nullable && node.default === undefined,
    ...(node.default !== undefined && { defaultValue: node.default }),
  };

  if (node.widget === 'hidden') return { ...base, kind: 'hidden' };
  if (node.enum) return { ...base, kind: 'select', options: node.enum.map(String) };

  switch (node.type) {
    case 'string':
      return {
        ...base,
        kind: stringKind(node),
        ...(node.minLength !== undefined && { minLength: node.minLength }),
        ...(node.maxLength !== undefined && { maxLength: node.maxLength }),
      };
    case 'number':
    case 'integer':
      return {
        ...base,
        kind: 'number',
        ...((node.minimum ?? node.exclusiveMinimum) !== undefined && {
          min: node.minimum ?? node.exclusiveMinimum,
        }),
        ...((node.maximum ?? node.exclusiveMaximum) !== undefined && {
          max: node.maximum ?? node.exclusiveMaximum,
        }),
        ...(node.type === 'integer' && { step: 1 }),
      };
    case 'boolean':
      // Solo es obligatorio si tiene que estar marcado (`z.literal(true)`, p. ej. un consentimiento)
      return { ...base, kind: 'checkbox', required: node.const === true };
    case 'array':
      if (node.items?.type === 'string') return { ...base, kind: 'list' };
      break;
    case 'object': {
      const fields = describeObject(node, path, [], base.required);
      if (isLocalized(node)) {
        return {
          ...base,
          kind: 'localized',
          fields: fields.map((field) => ({ ...field, locale: field.path.at(-1) as Locale })),
        };
      }
      return { ...base, kind: 'group', fields };
    }
  }
  throw new Error(`FieldFactory: el campo "${name}" tiene un tipo que no se sabe pintar`);
}

function describeObject(
  node: JsonSchema,
  parent: string[],
  omit: readonly string[] = [],
  parentRequired = true,
) {
  const required = new Set(node.required ?? []);
  return Object.entries(node.properties ?? {})
    .filter(([key]) => !omit.includes(key))
    .map(([key, child]) => {
      const path = [...parent, key];
      return describe(path.join('.'), path, child, parentRequired && required.has(key));
    });
}

/** Deja en los grupos `localized` solo los idiomas que se editan. */
function keepLocales(fields: readonly FieldSpec[], locales: readonly Locale[]): FieldSpec[] {
  return fields.map((field) => {
    if (!field.fields) return field;
    const children =
      field.kind === 'localized'
        ? field.fields.filter((child) => child.locale && locales.includes(child.locale))
        : keepLocales(field.fields, locales);
    return { ...field, fields: children };
  });
}

/** Campos del formulario de un esquema de objeto, en el orden del esquema. */
export function fieldsFromSchema(
  schema: z.ZodType,
  { omit = [], locales = FORM_LOCALES }: FieldOptions = {},
): FieldSpec[] {
  return keepLocales(describeObject(toJson(schema), [], omit), locales);
}

/** Valor de un campo en un objeto de valores, siguiendo su ruta. */
export function valueAt(values: unknown, path: readonly string[]): unknown {
  return path.reduce<unknown>(
    (current, key) =>
      current !== null && typeof current === 'object'
        ? (current as Record<string, unknown>)[key]
        : undefined,
    values,
  );
}

/**
 * Valor de un control HTML: fechas a `AAAA-MM-DD` o `AAAA-MM-DDTHH:MM` (en UTC: quien necesite
 * la hora de Madrid le pasa el texto ya convertido con `domain/`), listas por líneas.
 */
export function controlValue(spec: FieldSpec, value: unknown): string | undefined {
  const current = value ?? spec.defaultValue;
  if (current === undefined || current === null) return undefined;
  if (current instanceof Date) {
    const iso = current.toISOString();
    return spec.kind === 'date' ? iso.slice(0, 10) : iso.slice(0, 16);
  }
  if (Array.isArray(current)) return current.map(String).join('\n');
  return String(current);
}
