import { t } from '@core/i18n';
import { DEFAULT_LOCALE, isLocale, type Locale } from '@core/i18n/locales';

/**
 * Sustituye `{nombre}` por su valor. Falla si falta alguno: un texto a medias nunca llega a la
 * página.
 */
export function fill(template: string, values: Readonly<Record<string, string>>): string {
  return template.replace(/\{(\w+)\}/g, (_, name: string) => {
    const value = values[name];
    if (value === undefined) throw new Error(`Falta el valor de {${name}} en "${template}"`);
    return value;
  });
}

/** Texto de interfaz (`src/ui/i18n.json`), con valores opcionales para `{nombre}`. */
export function uiText(
  key: `ui.${string}`,
  locale: Locale,
  values?: Readonly<Record<string, string>>,
): string {
  const text = t(key, locale);
  return values ? fill(text, values) : text;
}

/**
 * Idioma de un componente: el que se le pase o, si no, el de la página (`Astro.currentLocale`,
 * que Astro deduce de la URL). Fuera de una página (tests), el idioma por defecto.
 */
export function resolveLocale(currentLocale: string | undefined, override?: Locale): Locale {
  if (override) return override;
  return isLocale(currentLocale) ? currentLocale : DEFAULT_LOCALE;
}
