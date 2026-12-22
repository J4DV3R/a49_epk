import { site } from '@core/config/site';
import { inLocale } from '@core/content/localized';
import { hasText, t, type TextParams } from '@core/i18n';
import type { Locale } from '@core/i18n/locales';
import { HOME_ROUTE, localePrefix, routePath } from '@core/i18n/routes';
import type { HomeSection, ModulePage, ModuleRegistry } from '@core/modules';

/**
 * Páginas públicas de la web (WP13): la portada más las páginas de los módulos visibles, en el
 * orden del registro. De aquí salen las rutas que genera `[...path].astro`, el menú, el pie y el
 * sitemap, así que una página que no existe no aparece en ningún sitio.
 */

export interface SitePage {
  /** Clave del módulo que la da. */
  module: string;
  /** Ruta completa con el prefijo del idioma y la barra final (`/conciertos/`). */
  path: string;
  page: ModulePage;
}

export interface SiteNavEntry {
  href: string;
  label: string;
}

/** Páginas de los módulos visibles en un idioma (las que no existen en él se descartan). */
export async function modulePages(registry: ModuleRegistry, locale: Locale): Promise<SitePage[]> {
  const modules = await registry.visible({ locale });
  const lists = await Promise.all(
    modules.map(async (m) => {
      const pages = (await m.pages?.({ locale })) ?? [];
      return pages.flatMap((page) => {
        const path = routePath(page.route, locale, page.params);
        return path === undefined ? [] : [{ module: m.key, path, page }];
      });
    }),
  );
  const seen = new Set<string>();
  return lists.flat().filter(({ path, module }) => {
    if (seen.has(path)) throw new Error(`Ruta repetida "${path}" (módulo "${module}")`);
    seen.add(path);
    return true;
  });
}

export interface SiteHomeSection {
  module: string;
  load: HomeSection['load'];
}

/**
 * Bloques de portada de los módulos visibles en un idioma, por su `order` (a igualdad, el del
 * registro). Un módulo oculto no aporta bloque.
 */
export async function homeSections(
  registry: ModuleRegistry,
  locale: Locale,
): Promise<SiteHomeSection[]> {
  const modules = await registry.visible({ locale });
  return modules
    .flatMap((m, index) => (m.homeSection ? [{ m, index, section: m.homeSection }] : []))
    .sort((a, b) => a.section.order - b.section.order || a.index - b.index)
    .map(({ m, section }) => ({ module: m.key, load: section.load }));
}

/** Parámetro `[...path]` de Astro para una ruta completa: sin prefijo de idioma ni barras. */
export function pathParam(path: string, locale: Locale): string {
  const prefix = localePrefix(locale);
  const rest = path.startsWith(`${prefix}/`) ? path.slice(prefix.length) : path;
  return rest.replace(/^\/+|\/+$/g, '');
}

/**
 * Navegación de la web en un idioma: Inicio y la página principal de cada módulo visible
 * (las que declaran `nav`). La usan el menú a pantalla completa y el pie (sin JS, ADR-0004 §3).
 */
export async function siteNav(registry: ModuleRegistry, locale: Locale): Promise<SiteNavEntry[]> {
  const home = routePath(HOME_ROUTE, locale);
  const pages = await modulePages(registry, locale);
  return [
    ...(home === undefined ? [] : [{ href: home, label: t('ui.nav.home', locale) }]),
    ...pages.flatMap(({ path, page }) =>
      page.nav ? [{ href: path, label: t(page.nav, locale) }] : [],
    ),
  ];
}

/** Texto en una línea: los títulos de sección pueden llevar saltos (`<Lines>`). */
export function oneLine(text: string): string {
  return text.replace(/\s*\n\s*/g, ' ').trim();
}

/** Título de una página interior: `Conciertos · A-49` (la portada lleva el título de la web). */
export function pageTitle(name: string, siteName: string): string {
  return `${oneLine(name)} · ${siteName}`;
}

/**
 * Título de una página interior para Google: el suyo (`<módulo>.seo.title`) o, si no existe en el
 * idioma, el de siempre (`pageTitle`).
 */
export function seoTitle(key: string, name: string, locale: Locale, params?: TextParams): string {
  return hasText(key, locale) ? t(key, locale, params) : pageTitle(name, site.name);
}

/**
 * Descripción de una página interior para Google: la suya (`<módulo>.seo.description`) o, si no
 * existe en el idioma, la de la web.
 */
export function pageDescription(key: string, locale: Locale): string {
  if (hasText(key, locale)) return t(key, locale);
  const description = inLocale(site.description, locale);
  if (!description) throw new Error(`Falta la descripción de la web en "${locale}"`);
  return description;
}
