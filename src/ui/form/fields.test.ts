import { z } from 'astro/zod';
import { describe, expect, it } from 'vitest';
import { instantSchema } from '@core/content/fields';
import { localized } from '@core/content/localized';
import { controlValue, FORM_LOCALES, fieldsFromSchema, valueAt, type FieldSpec } from './fields';

const byName = (fields: readonly FieldSpec[]) =>
  Object.fromEntries(fields.map((field) => [field.name, field]));

describe('fieldsFromSchema()', () => {
  const schema = z.object({
    id: z.string(),
    title: z.string().min(2).max(80),
    bio: z.string().max(2000),
    notes: z.string().meta({ widget: 'textarea' }),
    token: z.string().meta({ widget: 'hidden' }),
    email: z.email(),
    link: z.url().optional(),
    date: z.iso.date(),
    startsAt: z.date(),
    capacity: z.number().int().min(0).max(5000),
    price: z.number().nullable(),
    category: z.enum(['concierto', 'festival']),
    published: z.boolean().default(false),
    consent: z.literal(true),
    tags: z.array(z.string()),
    venue: z.object({ name: z.string(), city: z.string().optional() }),
    summary: localized(z.string()),
    optionalNote: localized(z.string()).nullable().optional(),
  });
  const fields = fieldsFromSchema(schema, { omit: ['id'] });
  const field = byName(fields);

  it('sigue el orden del esquema y omite lo pedido', () => {
    expect(fields.map((f) => f.name)).toEqual(Object.keys(schema.shape).filter((k) => k !== 'id'));
  });

  it('textos: corto, largo, área por meta y oculto', () => {
    expect(field.title).toMatchObject({
      kind: 'text',
      required: true,
      minLength: 2,
      maxLength: 80,
    });
    expect(field.bio).toMatchObject({ kind: 'textarea', maxLength: 2000 });
    expect(field.notes?.kind).toBe('textarea');
    expect(field.token?.kind).toBe('hidden');
  });

  it('formatos: correo, URL, fecha y fecha con hora', () => {
    expect(field.email?.kind).toBe('email');
    expect(field.link).toMatchObject({ kind: 'url', required: false });
    expect(field.date?.kind).toBe('date');
    expect(field.startsAt?.kind).toBe('datetime');
  });

  it('números: enteros con paso 1, límites y nulos no obligatorios', () => {
    expect(field.capacity).toMatchObject({ kind: 'number', min: 0, max: 5000, step: 1 });
    expect(field.price).toMatchObject({ kind: 'number', required: false });
    expect(field.price?.step).toBeUndefined();
  });

  it('enum → select; boolean → casilla (obligatoria solo si debe marcarse)', () => {
    expect(field.category).toMatchObject({ kind: 'select', options: ['concierto', 'festival'] });
    expect(field.published).toMatchObject({
      kind: 'checkbox',
      required: false,
      defaultValue: false,
    });
    expect(field.consent).toMatchObject({ kind: 'checkbox', required: true });
  });

  it('listas de textos, grupos y campos en dos idiomas', () => {
    expect(field.tags?.kind).toBe('list');
    expect(field.venue).toMatchObject({ kind: 'group' });
    expect(field.venue?.fields?.map((f) => [f.name, f.required])).toEqual([
      ['venue.name', true],
      ['venue.city', false],
    ]);
  });

  it('los campos en dos idiomas se piden solo en español (FORM_LOCALES)', () => {
    expect(FORM_LOCALES).toEqual(['es']);
    expect(field.summary?.kind).toBe('localized');
    expect(field.summary?.fields?.map((f) => [f.name, f.locale, f.required])).toEqual([
      ['summary.es', 'es', true],
    ]);
    expect(field.optionalNote?.required).toBe(false);
    expect(field.optionalNote?.fields?.map((f) => [f.name, f.locale, f.required])).toEqual([
      ['optionalNote.es', 'es', false],
    ]);
  });

  it('punto de extensión: con `locales` se piden también otros idiomas', () => {
    const nested = z.object({ venue: z.object({ note: localized(z.string()) }) });
    const [venue] = fieldsFromSchema(nested, { locales: ['es', 'en'] });
    expect(venue?.fields?.[0]?.fields?.map((f) => [f.name, f.locale, f.required])).toEqual([
      ['venue.note.es', 'es', true],
      ['venue.note.en', 'en', false],
    ]);
    const [esOnly] = fieldsFromSchema(nested);
    expect(esOnly?.fields?.[0]?.fields?.map((f) => f.name)).toEqual(['venue.note.es']);
  });

  it('falla con un tipo que no sabe pintar', () => {
    expect(() => fieldsFromSchema(z.object({ list: z.array(z.number()) }))).toThrow(/"list"/);
  });
});

describe('valueAt()', () => {
  it('sigue la ruta y da undefined si no existe', () => {
    const values = { venue: { name: 'Sala X' }, title: 'A' };
    expect(valueAt(values, ['venue', 'name'])).toBe('Sala X');
    expect(valueAt(values, ['venue', 'city'])).toBeUndefined();
    expect(valueAt(values, ['title', 'x'])).toBeUndefined();
    expect(valueAt(undefined, ['title'])).toBeUndefined();
  });
});

describe('controlValue()', () => {
  const spec = (kind: FieldSpec['kind'], defaultValue?: unknown): FieldSpec => ({
    name: 'x',
    path: ['x'],
    kind,
    required: false,
    ...(defaultValue !== undefined && { defaultValue }),
  });

  it('fechas en UTC con el formato de cada control', () => {
    const date = new Date('2026-12-04T21:30:00Z');
    expect(controlValue(spec('date'), date)).toBe('2026-12-04');
    expect(controlValue(spec('datetime'), date)).toBe('2026-12-04T21:30');
  });

  it('listas por líneas, valor por defecto y vacío', () => {
    expect(controlValue(spec('list'), ['a', 'b'])).toBe('a\nb');
    expect(controlValue(spec('number', 3), undefined)).toBe('3');
    expect(controlValue(spec('text'), null)).toBeUndefined();
  });

  it('admite uniones de fecha/hora opcionales como instantSchema y campos añadidos', () => {
    const withInstant = z.object({
      starts_at: instantSchema.nullable().optional(),
      extra_note: z.string().min(2),
    });
    const specs = fieldsFromSchema(withInstant);
    expect(specs.map((f) => [f.name, f.kind, f.required])).toEqual([
      ['starts_at', 'datetime', false],
      ['extra_note', 'text', true],
    ]);
  });
});
