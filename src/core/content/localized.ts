import { z } from 'astro/zod';
import type { Locale } from '@core/i18n/locales';

/**
 * Campo de contenido en los dos idiomas: `{ es, en }`.
 * El español es obligatorio; el inglés es opcional porque lo escribe la banda
 * y, sin traducción, la página no se genera en inglés (RNF-13).
 */
export type Localized<T> = { es: T; en?: T | undefined };

/**
 * Valor vacío: texto en blanco o lista vacía. Es el único criterio de "sin contenido"
 * y lo comparten la validación (`localized()`) y la consulta (`hasLocale()`).
 */
export function isBlank(value: unknown): boolean {
  if (value === undefined || value === null) return true;
  if (typeof value === 'string') return value.trim() === '';
  if (Array.isArray(value)) return value.length === 0;
  return false;
}

const BLANK_MESSAGE = 'No puede estar vacío; si no hay traducción, omite el idioma.';

/**
 * Esquema Zod de un campo localizado a partir del esquema de un idioma.
 * Rechaza valores vacíos en cualquier idioma: un inglés vacío se omite, no se guarda.
 */
export function localized<S extends z.ZodType>(schema: S) {
  const filled = schema.refine((value) => !isBlank(value), BLANK_MESSAGE);
  return z.object({
    es: filled,
    en: filled.optional(),
  } satisfies Record<Locale, z.ZodType>);
}

/** Valor en el idioma pedido, sin recurrir a otro idioma si falta. */
export function inLocale<T>(value: Localized<T>, locale: Locale): T | undefined {
  return value[locale];
}

/** Hay traducción: el valor existe y no está vacío. */
export function hasLocale<T>(value: Localized<T>, locale: Locale): boolean {
  return !isBlank(inLocale(value, locale));
}
