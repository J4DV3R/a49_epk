import { describe, expect, it } from 'vitest';
import { z } from 'astro/zod';
import { hasLocale, inLocale, localized } from './localized';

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
