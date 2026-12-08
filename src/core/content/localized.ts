import { z } from 'astro/zod';
import type { Locale } from '../i18n/locales';

/**
 * Campo de contenido en los dos idiomas: `{ es, en }`.
 * El español es obligatorio; el inglés es opcional porque lo escribe la banda
 * y, sin traducción, la página no se genera en inglés (RNF-13).
 */
export type Localized<T> = { es: T; en?: T | undefined };

/** Esquema Zod de un campo localizado a partir del esquema de un idioma. */
export function localized<S extends z.ZodType>(schema: S) {
  return z.object({
    es: schema,
    en: schema.optional(),
  } satisfies Record<Locale, z.ZodType>);
}

/** Valor en el idioma pedido, sin recurrir a otro idioma si falta. */
export function inLocale<T>(value: Localized<T>, locale: Locale): T | undefined {
  return value[locale];
}

/** Hay traducción: existe y, si es texto, no está vacía. */
export function hasLocale<T>(value: Localized<T>, locale: Locale): boolean {
  const v = inLocale(value, locale);
  return v !== undefined && !(typeof v === 'string' && v.trim() === '');
}
