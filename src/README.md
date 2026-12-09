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
                      visibilidad y estado de conciertos
  i18n/               Idiomas, t() y textos del núcleo; rutas por idioma (routes.ts);
                      test de aprobación de textos (approval.ts, RELEASE=1)
  seo/                <Seo> y SeoBuilder; JsonLdFactory (jsonld/); sitemap y robots.txt
  content/            localized(), esquemas, ContentService y SeedSource; semillas en seeds/
                      (solo datos con fuente en docs/fuentes.md)
  events/bus.ts       EventBus (WP3)
  http/               Pipeline: rateLimit, altcha, validate, auth, rbac, csrf, audit (WP3, WP4)
  auth/               Contraseñas, TOTP, sesiones, invitaciones, recuperación (WP4)
  adapters/           mail/, storage/, captcha/, embeds/ (WP3)
  db/                 Cliente, esquema y migraciones de Drizzle (WP3)
  repo/               Repository; BaseRepository y DbSource (WP3)
  privacy/            Purgas según los plazos de conservación (WP8)
  __fixtures__/       Módulo de prueba para los tests del registro (no se publica)
modules/              Un módulo por carpeta; se registra solo (ver modules/README.md)
ui/  client/  styles/ Componentes, scripts de cliente y estilos (WP1)
layouts/              BaseLayout
pages/                [...lang]/ (WP5), api/ (WP3+), admin/ (WP4, WP7); robots.txt y sitemaps
```

Las rutas de `pages/api` y `pages/admin` llevan `export const prerender = false`; el resto es
estático. Preact solo se usa en las islas del panel.
