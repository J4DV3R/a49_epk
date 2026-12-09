import { site } from '@core/config/site';
import { hasLocale, type Localized } from '@core/content/localized';
import { isSlug } from '@core/domain/slug';
import type { ModuleRoute } from '@core/modules';
import { DEFAULT_LOCALE, LOCALES, isLocale, type Locale } from './locales';

/**
 * Rutas por idioma (RF-15, CU-08). El español va en la raíz y el inglés bajo `/en`, igual que la
 * configuración `i18n` de Astro (`prefixDefaultLocale: false`).
 *
 * Una ruta se escribe por idioma, sin barras al principio ni al final, con segmentos en forma de
 * slug o parámetros `[nombre]`; `''` es la portada: `{ es: 'conciertos/[slug]', en: 'gigs/[slug]' }`.
 * La URL resultante lleva barra final (`/conciertos/`, `/en/gigs/…/`), como genera Astro.
 *
 * Una página existe en un idioma solo si tiene ruta en ese idioma y todo su contenido está escrito
 * en él. Nunca se usa el otro idioma como respaldo: sin inglés, no hay página en inglés.
 *
 * Se deniega por defecto: una ruta sin `content` solo existe en español. Para que exista en
 * inglés tiene que declarar de qué contenido depende (`content: [titulo, texto]`), o declarar
 * expresamente `content: []` si no depende de ninguno; en ese caso, sus textos de interfaz deben
 * existir en inglés (`hasTexts()`), o `t()` falla en el build.
 */

export interface PageRoute extends ModuleRoute {
  /**
   * Contenido localizado del que depende la página; si falta en un idioma, no se genera en él.
   * Sin `content`, la página solo existe en español; `[]` declara que no depende de ninguno.
   */
  content?: readonly (Localized<unknown> | undefined)[];
}

/** Valores de los parámetros `[nombre]`: el mismo en todos los idiomas o uno por idioma. */
export type RouteParams = Readonly<Record<string, string | Localized<string>>>;

const SEGMENT = /^(?:[a-z0-9]+(?:-[a-z0-9]+)*|\[[a-zA-Z]\w*\])$/;

/** Prefijo de la URL del idioma: `''` para el español y `/en` para el inglés. */
export function localePrefix(locale: Locale): string {
  return locale === DEFAULT_LOCALE ? '' : `/${locale}`;
}

/** Idioma de una ruta de la web a partir de su prefijo. */
export function localeFromPath(pathname: string): Locale {
  const first = pathname.split('/').find(Boolean);
  return first && first !== DEFAULT_LOCALE && isLocale(first) ? first : DEFAULT_LOCALE;
}

/** Valor del parámetro `[...lang]` de Astro: `undefined` en español, `'en'` en inglés. */
export function langParam(locale: Locale): string | undefined {
  return locale === DEFAULT_LOCALE ? undefined : locale;
}

/** Comprueba la forma de una ruta y devuelve sus segmentos. */
export function routeSegments(pattern: string): string[] {
  if (pattern === '') return [];
  const segments = pattern.split('/');
  for (const segment of segments) {
    if (!SEGMENT.test(segment)) {
      throw new Error(
        `Ruta no válida "${pattern}": segmentos en minúsculas sin tildes, o [parámetro]; sin barras al principio ni al final`,
      );
    }
  }
  return segments;
}

/** URL dentro de la web a partir del idioma y de la ruta ya rellena: `/`, `/conciertos/`, `/en/gigs/`. */
export function toUrlPath(locale: Locale, filled: string): string {
  return `${localePrefix(locale)}/${filled ? `${filled}/` : ''}`;
}

function paramIn(
  value: string | Localized<string> | undefined,
  locale: Locale,
): string | undefined {
  if (value === undefined) return undefined;
  return typeof value === 'string' ? value : value[locale];
}

/** Rellena los parámetros de una ruta en un idioma; `undefined` si falta alguno en ese idioma. */
export function fillPattern(
  pattern: string,
  locale: Locale,
  params: RouteParams = {},
): string | undefined {
  const filled: string[] = [];
  for (const segment of routeSegments(pattern)) {
    if (!segment.startsWith('[')) {
      filled.push(segment);
      continue;
    }
    const name = segment.slice(1, -1);
    const value = paramIn(params[name], locale);
    if (value === undefined) return undefined;
    if (!isSlug(value))
      throw new Error(`Parámetro "${name}" no válido en "${pattern}": "${value}"`);
    filled.push(value);
  }
  return filled.join('/');
}

function hasContent(route: PageRoute, locale: Locale): boolean {
  // Denegar por defecto: sin `content` declarado, solo en el idioma por defecto.
  if (route.content === undefined) return locale === DEFAULT_LOCALE;
  return route.content.every((field) => field !== undefined && hasLocale(field, locale));
}

/** URL de la página en un idioma, o `undefined` si la página no existe en ese idioma. */
export function routePath(
  route: PageRoute,
  locale: Locale,
  params?: RouteParams,
): string | undefined {
  const pattern = route.path[locale];
  if (pattern === undefined || !hasContent(route, locale)) return undefined;
  const filled = fillPattern(pattern, locale, params);
  return filled === undefined ? undefined : toUrlPath(locale, filled);
}

/** Idiomas en los que existe la página. */
export function routeLocales(route: PageRoute, params?: RouteParams): Locale[] {
  return LOCALES.filter((locale) => routePath(route, locale, params) !== undefined);
}

/** URL de la página en cada idioma en que existe: las `alternates` de `SeoInput` (`hreflang`). */
export function routeAlternates(
  route: PageRoute,
  params?: RouteParams,
): Partial<Record<Locale, string>> {
  const alternates: Partial<Record<Locale, string>> = {};
  for (const locale of LOCALES) {
    const path = routePath(route, locale, params);
    if (path !== undefined) alternates[locale] = path;
  }
  return alternates;
}

/** Portada: existe en un idioma si el título y la descripción de la web están escritos en él. */
export const HOME_ROUTE: PageRoute = {
  name: 'home',
  path: { es: '', en: '' },
  content: [site.title, site.description],
};

/**
 * Destino del cambio de idioma (CU-08): la misma página en el otro idioma o, si no está
 * traducida, la portada de ese idioma. `undefined` si en ese idioma no hay ninguna página:
 * entonces no se muestra el selector.
 */
export function switchLocalePath(
  route: PageRoute,
  target: Locale,
  params?: RouteParams,
  home: PageRoute = HOME_ROUTE,
): string | undefined {
  return routePath(route, target, params) ?? routePath(home, target);
}

/** Entradas de `getStaticPaths()` para una página bajo `src/pages/[...lang]/`. */
export function localeStaticPaths(
  route: PageRoute,
  params?: RouteParams,
): { params: { lang: string | undefined }; props: { locale: Locale } }[] {
  return routeLocales(route, params).map((locale) => ({
    params: { lang: langParam(locale) },
    props: { locale },
  }));
}
