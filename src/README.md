# src

Estructura del diseño (4.2). Las carpetas se crean cuando llega su paquete de trabajo (WP).

```
core/
  config/site.ts      Datos de la banda: nombre, alternateName, redes (WP2)
  modules.ts          Registro de módulos y contrato ModuleDefinition
  domain/             Lógica pura y tipos base: fechas, estado de conciertos, visibilidad (WP2)
  i18n/               Idiomas (locales.ts), textos, t() y rutas (WP2)
  seo/                SeoBuilder, JSON-LD, imagen OG (WP2)
  events/bus.ts       EventBus (WP3)
  http/               Pipeline: rateLimit, altcha, validate, auth, rbac, csrf, audit (WP3)
  auth/               Contraseñas, TOTP, sesiones, invitaciones, recuperación (WP4)
  adapters/           mail/, storage/, captcha/, embeds/ (WP3)
  db/                 Cliente, esquema y migraciones (WP3)
  repo/               Repository y BaseRepository (WP3)
  content/            localized() para campos { es, en }
  privacy/            Purgas según los plazos de conservación (WP8)
modules/              Un módulo por carpeta, registrado en modules/index.ts
ui/  client/  styles/ Componentes, scripts de cliente y estilos (WP1)
layouts/              BaseLayout
pages/                [...lang]/ (WP2), api/ (WP3+), admin/ (WP7)
```

Las rutas de `pages/api` y `pages/admin` llevan `export const prerender = false`; el resto es estático.
