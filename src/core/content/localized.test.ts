import { describe, expect, it } from 'vitest';
import { z } from 'astro/zod';
import { hasLocale, inLocale, isBlank, localized, type Localized } from './localized';

describe('localized()', () => {
  const title = localized(z.string().min(1));

  it('acepta español e inglés', () => {
    expect(title.parse({ es: 'Conciertos', en: 'Gigs' })).toEqual({ es: 'Conciertos', en: 'Gigs' });
  });

  it('acepta solo español: el inglés es opcional', () => {
    expect(title.parse({ es: 'Conciertos' })).toEqual({ es: 'Conciertos' });
  });

  it('exige el español', () => {
    expect(title.safeParse({ en: 'Gigs' }).success).toBe(false);
  });

  it('valida cada idioma con el esquema interno', () => {
    expect(title.safeParse({ es: '' }).success).toBe(false);
    expect(title.safeParse({ es: 'Conciertos', en: '' }).success).toBe(false);
    expect(title.safeParse({ es: 'Conciertos', en: 3 }).success).toBe(false);
  });

  it('descarta claves de otros idiomas', () => {
    expect(title.parse({ es: 'Conciertos', fr: 'Concerts' })).toEqual({ es: 'Conciertos' });
  });

  it('funciona con esquemas que no son texto', () => {
    const tags = localized(z.array(z.string()));
    expect(tags.parse({ es: ['rock'], en: ['rock'] })).toEqual({ es: ['rock'], en: ['rock'] });
  });
});

describe('inLocale() y hasLocale()', () => {
  it('devuelve el valor del idioma sin recurrir al otro', () => {
    const value = { es: 'Banda' };
    expect(inLocale(value, 'es')).toBe('Banda');
    expect(inLocale(value, 'en')).toBeUndefined();
  });

  it('considera sin traducir un texto vacío o ausente', () => {
    expect(hasLocale({ es: 'Banda', en: 'Band' }, 'en')).toBe(true);
    expect(hasLocale({ es: 'Banda', en: '  ' }, 'en')).toBe(false);
    expect(hasLocale({ es: 'Banda' }, 'en')).toBe(false);
    expect(hasLocale({ es: 0 }, 'es')).toBe(true);
  });
});

describe('isBlank(): un único criterio para validar y para consultar', () => {
  it.each([undefined, null, '', '   ', '\n\t', []])('%j está vacío', (value) => {
    expect(isBlank(value)).toBe(true);
  });

  it.each(['a', ' a ', ['rock'], 0, false, {}])('%j no está vacío', (value) => {
    expect(isBlank(value)).toBe(false);
  });

  it('localized() rechaza exactamente lo que hasLocale() da por no traducido', () => {
    const text = localized(z.string());
    const list = localized(z.array(z.string()));
    const cases: { schema: z.ZodType; value: Localized<unknown> }[] = [
      { schema: text, value: { es: 'Banda', en: '  ' } },
      { schema: text, value: { es: 'Banda', en: 'Band' } },
      { schema: list, value: { es: ['rock'], en: [] } },
      { schema: list, value: { es: ['rock'], en: ['rock'] } },
    ];
    for (const { schema, value } of cases) {
      expect(schema.safeParse(value).success, JSON.stringify(value)).toBe(hasLocale(value, 'en'));
    }
  });

  it('rechaza también un español vacío', () => {
    expect(localized(z.string()).safeParse({ es: ' ' }).success).toBe(false);
    expect(localized(z.array(z.string())).safeParse({ es: [] }).success).toBe(false);
  });
});
