# src

Estructura del diseño (4.2) con los cambios de los ADR. Las carpetas se crean cuando llega su
paquete de trabajo (WP). Alias: `@core/*`, `@modules/*` y `@ui/*`.

```
core/
  config/site.ts      Datos de la banda y URL canónica (única fuente; sin el correo)
  modules.ts          Registro de módulos y contrato ModuleDefinition
  capabilities.ts     Capacidades del despliegue (hoy mail = false)
  env.ts              Esquema de las variables de entorno (astro:env)
  domain/             Tipos base; lógica pura: fechas en Europe/Madrid, slugs, Specification,
                      visibilidad y estado de conciertos; enums.ts (valores únicos, ADR-0003)
  i18n/               Idiomas, t() y textos del núcleo; rutas por idioma (routes.ts);
                      test de aprobación de textos (approval.ts, RELEASE=1)
  seo/                <Seo> y SeoBuilder; JsonLdFactory (jsonld/); sitemap y robots.txt
  content/            localized(), esquemas, ContentService y SeedSource; origen del contenido
                      del build (source.ts: semillas o BD según BACKEND_ENABLED); semillas en seeds/
                      (solo datos con fuente en docs/fuentes.md)
  events/             EventBus, publicación limitada (una cada 60 s) y deploy hook (WP3)
  http/               Pipeline de la API y sus pasos: rateLimit, validate, altcha, csrf, audit;
                      auth y rbac como puntos de extensión (WP3, WP4); protecciones del
                      middleware (interruptor, no-store, comprobación de origen)
  auth/               Contraseñas, TOTP, sesiones, invitaciones, recuperación (WP4)
  adapters/           mail/ (nulo hasta tener dominio), storage/ (archivos en el repo de GitHub),
                      captcha/ (ALTCHA, sin cookies), embeds/ (solo interfaz) (WP3)
  db/                 Esquema de Drizzle (única fuente del modelo, ADR-0003), migraciones,
                      bases Zod (zod.ts), cliente, seed.ts y base de pruebas con PGlite (WP3)
  repo/               Repository; BaseRepository, SettingsRepository y DbSource (WP3)
  media/              Presets de variantes de imagen para <Picture> (WP3)
  privacy/            Purgas según los plazos de conservación (WP8)
  __fixtures__/       Módulo de prueba para los tests del registro (no se publica)
modules/              Un módulo por carpeta; se registra solo (ver modules/README.md)
ui/  client/  styles/ Componentes, scripts de cliente y estilos (WP1)
layouts/              BaseLayout
middleware.ts         Interruptor del backend (BACKEND_ENABLED), no-store y origen; sesión en WP4
pages/                [...lang]/ (WP5), api/ (WP3+: altcha/challenge), admin/ (WP4, WP7);
                      robots.txt y sitemaps
```

Las rutas de `pages/api` y `pages/admin` llevan `export const prerender = false`; el resto es
estático. Preact solo se usa en las islas del panel.
