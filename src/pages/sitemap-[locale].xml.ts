import type { APIRoute, GetStaticPaths } from 'astro';
import type { Locale } from '@core/i18n/locales';
import { renderUrlset, sitemapEntries, sitemapLocales } from '@core/seo/sitemap';
import { registry } from '@modules/index';

// Sitemap de cada idioma con páginas: la portada y las páginas de los módulos visibles.
export const getStaticPaths = (async () =>
  (await sitemapLocales(registry)).map((locale) => ({
    params: { locale },
    props: { locale },
  }))) satisfies GetStaticPaths;

export const GET: APIRoute<{ locale: Locale }> = async ({ props }) =>
  new Response(renderUrlset(await sitemapEntries(registry, props.locale)), {
    headers: { 'Content-Type': 'application/xml; charset=utf-8' },
  });
