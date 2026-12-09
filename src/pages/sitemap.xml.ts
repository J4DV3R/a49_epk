import type { APIRoute } from 'astro';
import { renderSitemapIndex, sitemapLocales } from '@core/seo/sitemap';
import { registry } from '@modules/index';

// Índice de sitemaps: uno por idioma que tenga páginas (hoy, solo el español).
export const GET: APIRoute = async () =>
  new Response(renderSitemapIndex(await sitemapLocales(registry)), {
    headers: { 'Content-Type': 'application/xml; charset=utf-8' },
  });
