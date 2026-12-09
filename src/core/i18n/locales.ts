/**
 * Idiomas de la web. Única fuente: la usan la configuración de Astro, `localized()` y el i18n.
 * El español es el idioma por defecto (sin prefijo); el inglés va bajo `/en`.
 */
export const LOCALES = ['es', 'en'] as const;

export type Locale = (typeof LOCALES)[number];

export const DEFAULT_LOCALE = 'es' satisfies Locale;

export function isLocale(value: unknown): value is Locale {
  return typeof value === 'string' && (LOCALES as readonly string[]).includes(value);
}

/**
 * Etiqueta regional de cada idioma (BCP 47): formatos de fecha con `Intl` y `og:locale`
 * (`es_ES`). El inglés usa la variante británica por ser una banda europea.
 */
export const LOCALE_TAGS = { es: 'es-ES', en: 'en-GB' } as const satisfies Record<Locale, string>;
