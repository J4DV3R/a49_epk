import type { APIRoute } from 'astro';
import { renderRobots } from '@core/seo/sitemap';

// robots.txt generado en el build: la URL del sitemap sale de site.ts.
export const GET: APIRoute = () =>
  new Response(renderRobots(), { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
