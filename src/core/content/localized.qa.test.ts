// Casos límite de los campos localizados añadidos por QA (WP0). Los marcados como
// «defecto» fallan con la implementación actual y documentan el comportamiento esperado.
import { describe, expect, it } from 'vitest';
import { z } from 'astro/zod';
import { hasLocale, inLocale, localized } from './localized';

describe('localized() sin inglés', () => {
  const title = localized(z.string().min(1));

  it('un `en: undefined` explícito equivale a no tener traducción', () => {
    const parsed = title.parse({ es: 'Conciertos', en: undefined });
    expect(parsed.es).toBe('Conciertos');
    expect(hasLocale(parsed, 'en')).toBe(false);
    expect(inLocale(parsed, 'en')).toBeUndefined();
  });

  it('nunca recurre al español cuando falta el inglés', () => {
    const parsed = title.parse({ es: 'Conciertos' });
    expect(inLocale(parsed, 'en')).toBeUndefined();
    expect(hasLocale(parsed, 'en')).toBe(false);
  });

  it('el español sigue siendo obligatorio aunque haya inglés', () => {
    expect(title.safeParse({ en: 'Gigs' }).success).toBe(false);
    expect(title.safeParse({ es: undefined, en: 'Gigs' }).success).toBe(false);
  });

  it('rechaza valores que no son objeto', () => {
    for (const value of [null, undefined, 'Conciertos', ['Conciertos'], 3]) {
      expect(title.safeParse(value).success, JSON.stringify(value)).toBe(false);
    }
  });

  it('se puede anidar en un esquema de módulo y el inglés sigue siendo opcional', () => {
    const concert = z.object({ slug: z.string(), title, report: localized(z.string()).optional() });
    expect(concert.parse({ slug: 'malandar', title: { es: 'Malandar' } })).toEqual({
      slug: 'malandar',
      title: { es: 'Malandar' },
    });
  });
});

describe('coherencia entre el esquema y hasLocale()', () => {
  it('defecto: una lista vacía en inglés no cuenta como traducción', () => {
    // Para texto, '' o '  ' = sin traducir; para listas debería valer lo mismo,
    // o se generaría una página en inglés vacía.
    expect(hasLocale({ es: ['rock'], en: [] }, 'en')).toBe(false);
  });

  it('defecto: un texto de solo espacios no pasa la validación (el esquema y hasLocale coinciden)', () => {
    const title = localized(z.string().min(1));
    // hasLocale lo considera sin traducir, pero el esquema lo acepta como válido.
    expect(hasLocale({ es: 'Banda', en: '   ' }, 'en')).toBe(false);
    expect(title.safeParse({ es: 'Banda', en: '   ' }).success).toBe(false);
  });
});
