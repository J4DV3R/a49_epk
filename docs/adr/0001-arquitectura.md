# ADR 0001 · Stack y arquitectura de la web de A-49

- **Estado**: aceptada (diseño aprobado por el usuario).
- **Fecha**: 2026-12-08.

## Contexto
La web actual es un EPK de una sola página (`index.html` con CSS y JS dentro, sin backend, en Vercel). Pasa a ser la web de una banda profesional para fans y profesionales, con estas condiciones:
- Modular: apartados que se editan, activan o añaden sin tocar el resto. Lo que no tiene contenido no aparece en ningún sitio.
- Con frontend y backend; panel de administración con cuentas seguras (invitación, verificación del correo, 2FA), conforme a RGPD, LOPDGDD y LSSI-CE.
- Ninguna cookie en la web pública; en el panel, solo la de sesión.
- Español e inglés; el inglés lo escribe la banda.
- Solo planes gratuitos, datos en la UE.
- Mantener la estética, la accesibilidad, el renderizado para Google y la desambiguación frente a la otra A-49.
- La construye un equipo de agentes en paralelo, por ramas.

## Decisión
1. **Astro 5 + TypeScript estricto en modo híbrido**, un solo repositorio. Páginas públicas estáticas (SSG); `/api/*` y `/admin/*` en funciones serverless de Vercel (`fra1`).
2. **Cliente**: TS vanilla en la parte pública; islas de Preact en el panel.
3. **Datos**: Postgres en Neon (eu-central-1) con Drizzle y migraciones. Archivos en Cloudflare R2 (jurisdicción UE) con variantes generadas por `sharp`.
4. **Correo**: Resend (UE). **Antispam**: ALTCHA alojado en la propia web + honeypot + rate limit.
5. **Cuentas**: `@node-rs/argon2` (argon2id), TOTP con `otpauth`, secretos TOTP cifrados con AES-GCM, sesiones en servidor con una única cookie `__Host-a49_session`.
6. **Publicación**: al guardar, `EventBus` → deploy hook de Vercel; cron diario para reconstruir y purgar datos.
7. **Arquitectura modular**: cada apartado es un módulo (`src/modules/<m>/`) que cumple `ModuleDefinition` (esquema Zod, repositorio, `isVisible()`, rutas, sección de portada, JSON-LD, sitemap, feeds, panel, permisos, `audience: 'public' | 'admin'`). El núcleo solo genera rutas, menú, portada, sitemap y JSON-LD de los módulos visibles.
8. **Patrones**: Registry, Specification (visibilidad, estado de conciertos), Repository + Template Method, Adapter (correo, almacenamiento, captcha, embeds), Strategy (variantes, purgas), Facade (`ContentService`, embeds), Factory (JSON-LD, campos de formulario), Builder (`SeoBuilder`), Observer (`EventBus`, IntersectionObserver), Chain of Responsibility (pipeline HTTP), Composite (portada y layouts), Proxy (RBAC), Singleton perezoso (cliente de BD).
9. **Una sola fuente por cosa**: Zod para tipos, validación y formularios; `site.ts` para los datos de la banda; `tokens.css` + `ui/` para estilos; `domain/` para reglas; `SeoBuilder` para el head; un árbol `pages/[...lang]` para los dos idiomas.

## Alternativas descartadas
- **Mantener HTML estático sin build**: no permite módulos, panel, i18n ni datos estructurados generados sin duplicar código.
- **SPA o SSR completo** (Next.js, SvelteKit en SSR): más JS en cliente y la web pública dependería del servidor y de la BD; choca con RNF-01 (JS < 30 KB) y RNF-10 (web pública estática).
- **CMS externo (headless)**: añade un proveedor más, cuentas fuera del control de la banda y, en general, cookies o datos fuera de la UE.
- **Cuentas con un proveedor de identidad externo**: cookies y datos de terceros; el diseño exige solo `__Host-a49_session`.
- **reCAPTCHA / hCaptcha / Turnstile**: usan cookies o terceros; se elige ALTCHA.
- **Cloudflare Pages como despliegue inicial**: se queda como salida si el plan Hobby de Vercel deja de servir, aislado por los adaptadores.

## Consecuencias
- **Positivas**: la web pública es rápida, no depende de la BD y no pone cookies. Añadir un módulo (también uno interno) es crear una carpeta. Los proveedores se cambian con un adaptador. Los agentes trabajan en paralelo sobre carpetas separadas.
- **Negativas y riesgos** (detalle en `docs/backlog.md`, §5):
  - Cada cambio de contenido exige un nuevo build (1-2 min) y un mecanismo de debounce que en serverless necesita estado persistente (R-09).
  - El plan Hobby de Vercel es para uso no comercial (R-20).
  - El correo saliente necesita un dominio propio verificado (R-10).
  - La CSP estricta con hashes condiciona cómo se hacen las View Transitions, ALTCHA y las islas (R-15).
  - Zod y Drizzle pueden duplicar la definición de datos si no se deriva uno de otro (R-06).
  - Límites de tamaño y duración de las funciones para subir archivos grandes (R-13).
