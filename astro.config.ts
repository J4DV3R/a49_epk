import { defineConfig } from 'astro/config';
import vercel from '@astrojs/vercel';
import { DEFAULT_LOCALE, LOCALES } from './src/core/i18n/locales';

// Páginas públicas estáticas; las rutas de /api y /admin llevan `export const prerender = false`
// y se despliegan como funciones de Vercel (región fra1, fijada en vercel.json).
export default defineConfig({
  site: 'https://a49epk.vercel.app',
  output: 'static',
  adapter: vercel(),
  i18n: {
    locales: [...LOCALES],
    defaultLocale: DEFAULT_LOCALE,
    routing: { prefixDefaultLocale: false },
  },
});
