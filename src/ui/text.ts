import { t, type TextParams } from '@core/i18n';
import { DEFAULT_LOCALE, isLocale, type Locale } from '@core/i18n/locales';

/**
 * Texto de interfaz (`src/ui/i18n.json`). Los huecos `{nombre}` se rellenan con `params` en
 * `t()` del núcleo, que falla si falta alguno: un texto a medias nunca llega a la página.
 */
export function uiText(key: `ui.${string}`, locale: Locale, params?: TextParams): string {
  return t(key, locale, params);
}

/**
 * Idioma de un componente: el que se le pase o, si no, el de la página (`Astro.currentLocale`,
 * que Astro deduce de la URL). Fuera de una página (tests), el idioma por defecto.
 */
export function resolveLocale(currentLocale: string | undefined, override?: Locale): Locale {
  if (override) return override;
  return isLocale(currentLocale) ? currentLocale : DEFAULT_LOCALE;
}
