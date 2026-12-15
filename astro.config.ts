import { defineConfig } from 'astro/config';
import preact from '@astrojs/preact';
import vercel from '@astrojs/vercel';
import { site } from './src/core/config/site';
import { envSchema } from './src/core/env';
import { DEFAULT_LOCALE, LOCALES } from './src/core/i18n/locales';

// Páginas públicas estáticas; las rutas de /api y /admin llevan `export const prerender = false`
// y se despliegan como funciones de Vercel (región fra1, fijada en vercel.json).
export default defineConfig({
  site: site.url,
  output: 'static',
  adapter: vercel(),
  // Elimina CSS externo bloqueante en 4G (paridad con main:index.html; compatible con hashes de style-src-elem en ADR-0004).
  build: { inlineStylesheets: 'always' },
  // Preact solo para las islas del panel (/admin); la web pública no lleva framework de cliente.
  integrations: [preact()],
  prefetch: { prefetchAll: true, defaultStrategy: 'hover' },
  // Sin resaltado de código (no se usa y Shiki mete estilos en línea, incompatibles con la CSP).
  markdown: { syntaxHighlight: false },
  i18n: {
    locales: [...LOCALES],
    defaultLocale: DEFAULT_LOCALE,
    routing: { prefixDefaultLocale: false },
  },
  env: { schema: envSchema },
  // La comprobación de origen la hace src/middleware.ts (originCheck): es más estricta (también
  // JSON) y responde con no-store. La de Astro responde antes del middleware y sin no-store.
  //
  // CSP estricta (WP11, ADR-0004 §2): Astro pone en cada página un <meta> con los hashes de sus
  // <script> y <style>, así que no hace falta 'unsafe-inline' en scripts ni en elementos de estilo.
  // Solo los atributos `style` (variables `--d`, `--bn`) quedan con 'unsafe-inline'.
  // `frame-ancestors` no vale en un <meta>: va en la cabecera de vercel.json, que se combina con
  // esta (el navegador exige las dos).
  security: {
    checkOrigin: false,
    csp: {
      directives: [
        "default-src 'self'",
        "img-src 'self' data: https://i.ytimg.com",
        "font-src 'self'",
        "connect-src 'self'",
        'frame-src https://www.youtube-nocookie.com',
        "object-src 'none'",
        "base-uri 'self'",
        "form-action 'self'",
      ],
      styleDirective: {
        resources: [
          { resource: "'self'", kind: 'element' },
          { resource: "'unsafe-inline'", kind: 'attribute' },
        ],
      },
    },
  },
});
