import { site as defaultSite, type SiteConfig } from '@core/config/site';
import { dateInZone } from '@core/domain/dates';
import { LOCALES, type Locale } from '@core/i18n/locales';
import { HOME_ROUTE, localeFromPath, routePath, type PageRoute } from '@core/i18n/routes';
import type { ModuleRegistry, SitemapEntry } from '@core/modules';
import { modulePages } from '@core/pages';
import { absoluteUrl, isInternalPath, pagePath } from './url';

/**
 * Sitemap por idioma, índice de sitemaps y robots.txt (RNF-04, CU-21), generados en el build
 * desde el registro de módulos: solo entran las páginas que existen (portada y módulos visibles)
 * y en los idiomas en que existen. Sustituyen a `public/sitemap.xml` y `public/robots.txt`.
 *
 * - `/sitemap.xml`: índice con un sitemap por idioma que tenga páginas.
 * - `/sitemap-es.xml`, `/sitemap-en.xml`: páginas de cada idioma.
 */

/** Ruta del sitemap de un idioma. */
export function sitemapPath(locale: Locale): string {
  return `/sitemap-${locale}.xml`;
}

/** Páginas del núcleo que no son de ningún módulo. */
export const CORE_PAGES: readonly PageRoute[] = [HOME_ROUTE];

/** Páginas de un idioma: las del núcleo que existen en él y las de los módulos visibles. */
export async function sitemapEntries(
  registry: ModuleRegistry,
  locale: Locale,
  corePages: readonly PageRoute[] = CORE_PAGES,
): Promise<SitemapEntry[]> {
  const core = corePages.flatMap((route) => {
    const path = routePath(route, locale);
    return path === undefined ? [] : [{ path }];
  });
  const modules = await registry.visible({ locale });
  const fromModules = await Promise.all(
    modules.map(async (m) => {
      const entries = (await m.sitemap?.({ locale })) ?? [];
      return entries.map((entry) => {
        // Solo rutas internas de ese idioma (nada de `//otro.example`), con su barra final.
        if (!isInternalPath(entry.path) || localeFromPath(entry.path) !== locale) {
          throw new Error(
            `El módulo "${m.key}" da una ruta de sitemap ajena a "${locale}": ${entry.path}`,
          );
        }
        return { ...entry, path: pagePath(entry.path, `Sitemap de "${m.key}"`) };
      });
    }),
  );
  // Las páginas de los módulos (WP13) entran solas; `sitemap()` añade lo que no sea una página.
  const pages = (await modulePages(registry, locale)).map(({ path }) => ({ path }));
  const seen = new Set<string>();
  return [...core, ...pages, ...fromModules.flat()].filter(
    ({ path }) => !seen.has(path) && seen.add(path),
  );
}

/** Idiomas que tienen al menos una página (y, por tanto, sitemap). */
export async function sitemapLocales(
  registry: ModuleRegistry,
  corePages: readonly PageRoute[] = CORE_PAGES,
): Promise<Locale[]> {
  const counts = await Promise.all(
    LOCALES.map(async (l) => (await sitemapEntries(registry, l, corePages)).length),
  );
  return LOCALES.filter((_, i) => (counts[i] ?? 0) > 0);
}

const XML_ESCAPES: Readonly<Record<string, string>> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&apos;',
};
const xml = (text: string) => text.replace(/[&<>"']/g, (c) => XML_ESCAPES[c] ?? c);

const lastmod = (date: Date | undefined) =>
  date ? `\n    <lastmod>${dateInZone(date)}</lastmod>` : '';

/** `<urlset>` de un idioma, con URL completas a partir de `site.url`. */
export function renderUrlset(
  entries: readonly SitemapEntry[],
  site: SiteConfig = defaultSite,
): string {
  const urls = entries
    .map(
      (e) =>
        `  <url>\n    <loc>${xml(absoluteUrl(e.path, site.url))}</loc>${lastmod(e.lastmod)}\n  </url>\n`,
    )
    .join('');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}</urlset>\n`;
}

/** Índice de sitemaps: uno por idioma con páginas. */
export function renderSitemapIndex(
  locales: readonly Locale[],
  site: SiteConfig = defaultSite,
): string {
  const items = locales
    .map(
      (l) =>
        `  <sitemap>\n    <loc>${xml(absoluteUrl(sitemapPath(l), site.url))}</loc>\n  </sitemap>\n`,
    )
    .join('');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${items}</sitemapindex>\n`;
}

/** robots.txt: todo rastreable y el índice de sitemaps (igual que el de la web actual). */
export function renderRobots(site: SiteConfig = defaultSite): string {
  return `User-agent: *\nAllow: /\n\nSitemap: ${absoluteUrl('/sitemap.xml', site.url)}\n`;
}
