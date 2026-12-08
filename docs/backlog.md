# Backlog de la web de A-49

Documento de trabajo del equipo de agentes. La fuente de verdad es el diseño aprobado (requisitos, casos de uso, arquitectura). Este backlog solo lo reparte en paquetes de trabajo (WP), sin añadir requisitos. Las marcas **[Propuesta JP]** son repartos de trabajo que el diseño no fija: valen hasta que el usuario o el orquestador digan otra cosa (ver §5).

- Roles: **A** = frontend/UI, **B** = contenido, SEO e i18n, **C** = backend y seguridad, **QA**, **VC** = verificador de contenido, **JP** = jefe de proyecto.
- Ramas: `main` (producción, no se toca), `develop` (integración, solo el orquestador), `feat/wpN-nombre` (una por WP, creada desde `develop`).
- Ciclo por WP: entrega con tests → QA y VC en paralelo → correcciones → revisión del JP → integración en `develop`.

## 0. Oleadas

| Oleada | A | B | C | Otros | Depende de |
|---|---|---|---|---|---|
| 0 | — | — | WP0 base | JP: backlog. VC: `docs/fuentes.md` | — |
| 1 | WP1 UI y cliente | WP2 i18n, SEO, JSON-LD, Specification | WP3 datos, pipeline, adaptadores, EventBus | | WP0 |
| 2 | WP5 páginas ES y paridad | WP6 conciertos, miembros, prensa | WP4 cuentas y seguridad | | WP1, WP2, WP3 |
| Hito 1 | | | | QA + VC + JP sobre `develop`; aprobación del usuario para `main` | |
| 3 | WP7 panel y media | WP9 EPK, galerías, noticias | WP8 formularios, newsletter, cron, purgas | | WP4, WP5, WP6 |
| 4 | Pulido de fluidez (sin número de WP, ver R-01) | WP10 inglés y OG | WP11 legal y CSP | | WP7, WP8, WP9 |
| Hito 2 (MVP) | | | | QA completo + VC + JP; aprobación del usuario para `main` | |

---

## 1. Paquetes de trabajo

Convenciones de rutas usadas abajo (las crea WP0):
- Tests unitarios junto al código: `*.test.ts`. E2E de QA: `tests/e2e/`. Comprobaciones transversales: `tests/checks/`.
- Un módulo vive en `src/modules/<m>/` con `schema.ts`, `repository.ts`, `jsonld.ts`, `admin.ts`, `components/`, `routes.ts`, `events.ts`, `i18n.json`, `index.ts`.

### WP0 · Base del proyecto
- **Responsable**: C. **Rama**: `feat/wp0-base` (ya creada). En paralelo: JP `feat/wp0-backlog`, VC `feat/wp0-fuentes`.
- **Objetivo**: proyecto Astro 5 vacío pero completo en herramientas, con los contratos y puntos de extensión que permiten a A, B y C trabajar en paralelo en la oleada 1 sin tocar los mismos archivos.
- **Tareas**:
  1. Estáticos de la web actual a `public/` (`img/`, `fonts/`, iconos, `og-image.jpg`, `googlefb0f0ec7056ec9a1.html`). `index.html` de una página fuera de la rama (sigue en `main` como referencia).
  2. `package.json` con todas las dependencias que prevé el diseño (astro, @astrojs/vercel, @astrojs/preact, preact, zod, drizzle-orm, drizzle-kit, driver de Neon, @node-rs/argon2, otpauth, sharp, altcha / altcha-lib, SDK de Resend, cliente S3 para R2, vitest, @playwright/test, @axe-core/playwright, @lhci/cli, eslint, prettier, typescript) y los scripts contrato: `dev`, `build`, `preview`, `lint`, `typecheck`, `test`, `test:e2e`, `lhci`, `db:generate`, `db:migrate`.
  3. `astro.config.mjs`: adaptador Vercel (región `fra1`), páginas estáticas por defecto con rutas bajo demanda para `/api` y `/admin`, integración Preact, prefetch activado.
  4. `tsconfig.json` estricto con alias (`@core/*`, `@modules/*`, `@ui/*`). `eslint.config.js`, `.prettierrc`.
  5. `vitest.config.ts`, `playwright.config.ts` (proyectos 1440, 1024, 768, 375 y 1024×6000), `lighthouserc.json` con los umbrales de RNF-01.
  6. `.github/workflows/ci.yml`: lint → typecheck → test → build → e2e (+axe) → Lighthouse CI.
  7. `tests/checks/`: comprobaciones transversales vacías pero cableadas (cero cookies, correo ausente del HTML, viewport 1024×6000, módulos vacíos ocultos); se activan cuando haya páginas.
  8. `vercel.json` con las cabeceras actuales (sin endurecer CSP: eso es WP11) y región. `.gitignore` solo con artefactos estándar. `.env.example` con los nombres de variables previstos.
  9. Contratos en código (solo tipos y esqueletos, sin lógica de negocio):
     - `src/core/modules.ts`: tipo `ModuleDefinition` (§4.3 del diseño) y registro que descubre los módulos con `import.meta.glob('../modules/*/index.ts')`, de forma que añadir un módulo no edita ningún archivo compartido. Orden y activación leídos de `settings` (por ahora, valores por defecto).
     - `src/core/content/ContentService.ts`: interfaz `ContentSource` (la implementan B con semillas y C con la BD).
     - `src/core/i18n/index.ts`: firma de `t(key, lang)` que fusiona `core/i18n/{es,en}.json` + `src/ui/i18n.json` + `src/modules/*/i18n.json` (implementación real en WP2).
     - `src/core/seo/Seo.astro`: componente con sus props definitivas y cuerpo mínimo (implementación real en WP2).
     - `src/core/config/site.ts`: datos de la banda copiados de `main:index.html` (nombre, `alternateName` ["A49", "what.the.a49"], redes, URL), sin el correo.
     - `src/core/env.ts`: lectura y validación Zod de variables de entorno.
  10. Página provisional `src/pages/index.astro` (solo para que el build y el smoke test tengan algo; WP5 la sustituye).
- **Dependencias**: ninguna.
- **Aceptación**:
  - `lint`, `typecheck`, `test`, `build` y CI en verde; `git status` limpio sin archivos auxiliares.
  - Un módulo de ejemplo dentro de un test unitario se registra sin tocar `modules.ts`.
  - `public/` sirve las mismas rutas de imagen y fuente que la web actual; el archivo de Google Search Console sigue accesible.
  - QA: smoke e2e (la página carga, cero cookies). VC: `site.ts` coincide con `main:index.html` y no contiene el correo.
- **Cubre**: RNF-05 (cabeceras), RNF-11, RNF-12; base de RF-44.

### WP1 · UI y cliente
- **Responsable**: A. **Rama**: `feat/wp1-ui`.
- **Objetivo**: estilos y componentes reutilizables migrados del `index.html` actual, y el JS de cliente compartido.
- **Tareas**:
  1. `src/styles/tokens.css` (variables `:root` de la web actual), `src/styles/base.css`, `@font-face` de Bebas Neue y Quicksand desde `public/fonts/`.
  2. `src/ui/`: marco de foto (línea roja desplazada + filete claro), retrato 4:5 B/N con color al pasar el ratón, círculos de rayos siempre completos, chips, botones, visor de imágenes (cartel y galería), menú a pantalla completa, rayas laterales, pie mínimo, botón volver arriba, indicador "Desliza", logo de portada.
  3. `src/ui/form/`: campos primitivos accesibles + `FieldFactory` (campo por tipo Zod) que usarán el panel (WP7) y los formularios públicos (WP8).
  4. `src/ui/i18n.json`: claves de los textos de estos componentes (solo ES, copiados de la web actual).
  5. `src/client/`: un único IntersectionObserver compartido (revelados `.in` / `.above`, rayas activas, lazy), menú, visor, volver arriba, botón "Ver correo" (el correo se compone en cliente, nunca en HTML), botón copiar (para RF-20). Todo respeta `prefers-reduced-motion` y anima solo `transform` y `opacity`. Sin `localStorage`, `sessionStorage` ni cookies.
  6. `src/layouts/BaseLayout.astro`: estructura común, slot de contenido, `<Seo>` del contrato de WP0, skip link, foco visible.
- **Dependencias**: WP0.
- **Aceptación**:
  - Tests de componentes con el contenedor de Astro (sin páginas de prueba en el repo) y unitarios de `client/`.
  - Ningún texto fijo en componentes (todo por `t()`); ningún color o tamaño fuera de `tokens.css`.
  - Ningún componente duplicado respecto a otro de `ui/`.
  - QA: axe sin fallos en los componentes renderizados, navegación completa por teclado del menú y el visor, reduced-motion desactiva animaciones, JS de cliente medido contra el presupuesto de 30 KB gzip.
  - VC: los textos de `ui/i18n.json` son idénticos a los de `main:index.html`.
- **Cubre**: RNF-02, RNF-03, RNF-08 (cliente), RNF-13 (componentes), RNF-15 (piezas visuales); apoyo a RF-04, RF-09, RF-13, RF-20.

### WP2 · i18n, SEO, JSON-LD y Specification de visibilidad
- **Responsable**: B. **Rama**: `feat/wp2-i18n-seo`.
- **Objetivo**: un único sistema de idiomas, head SEO y datos estructurados, y las reglas de dominio compartidas.
- **Tareas**:
  1. `src/core/i18n/`: `t()` real, `es.json`, `en.json` (vacío hasta tener textos), `routes.ts` (slugs por idioma, página equivalente o índice si no está traducida).
  2. `src/core/content/localized.ts`: `localized()` para campos `{es, en}` y la regla "sin `en` no se genera la página en inglés".
  3. `src/core/domain/`: `dates.ts`, `slug.ts`, `concertStatus.ts` (próximo / anterior, zona Europe/Madrid), `visibility.ts` (habilitado Y con contenido publicado). Puras, usables en build, cron y cliente.
  4. `src/core/seo/`: `SeoBuilder` (title, description, canonical, OG, `hreflang`, JSON-LD) e implementación de `Seo.astro`.
  5. `src/core/seo/jsonld/`: factory + builders `WebSite`, `MusicGroup` (con `alternateName`, sin correo), `Person`, `MusicEvent`, `NewsArticle`, `BreadcrumbList`.
  6. Generadores a partir del registro: `src/pages/sitemap-index.xml.ts` + sitemap por idioma, `src/pages/robots.txt.ts` (sustituye a `public/robots.txt`).
  7. `src/core/content/ContentService.ts` (fachada) + `SeedSource` que lee `src/core/content/seeds/*.json`.
  8. Semillas de los módulos de la oleada 2 (`settings`, miembros, conciertos y salas, prensa) a partir de `docs/fuentes.md` **[Propuesta JP, ver R-02]**.
  9. Contratos de datos adelantados: `src/modules/{members,concerts,press}/schema.ts` (Zod, con `localized()`), para que A (WP5) y B (WP6) trabajen en paralelo en la oleada 2 **[Propuesta JP]**.
- **Dependencias**: WP0.
- **Aceptación**:
  - Unitarios: `concertStatus` (límite de medianoche, cambio de hora), `visibility`, `t()` con claves ausentes, `routes.ts`, cada builder JSON-LD validado contra un ejemplo esperado, `SeoBuilder`.
  - Ningún dato de la banda fuera de `site.ts`; ningún builder emite correo ni "A-49 Sevilla".
  - Un módulo invisible no aparece en sitemap ni JSON-LD (test con el registro).
  - QA: sitemap y robots válidos, `hreflang` recíproco solo entre páginas que existen en ambos idiomas.
  - VC: cada dato de las semillas tiene entrada en `docs/fuentes.md`; `alternateName` y desambiguación coherentes.
- **Cubre**: RF-15, RF-40, RF-41 (salvo imagen OG por concierto), RF-34 (generadores), RNF-04, RNF-13, RNF-14 (semillas); CU-08, CU-21.

### WP3 · Datos, repositorios, pipeline, adaptadores y EventBus
- **Responsable**: C. **Rama**: `feat/wp3-datos`.
- **Objetivo**: capa de servidor común sobre la que se construyen cuentas, panel y formularios.
- **Tareas**:
  1. `src/core/db/`: cliente (Singleton perezoso), `schema/content.ts` (`settings`, `members`, `venues`, `concerts`, `galleries`, `gallery_items`, `media`, `posts`, `press`, `epk_assets`), `schema/technical.ts` (`rate_limits`, `altcha_used`), migraciones en `src/core/db/migrations/`, `seed.ts` que importa las semillas de WP2 a la BD.
  2. `src/core/repo/BaseRepository.ts` (Template Method: CRUD, publicado/borrador, paginación) y `DbSource.ts` (implementa `ContentSource`).
  3. `src/core/http/pipeline.ts` (Chain of Responsibility) + pasos `rateLimit` (IP con hash y sal diaria), `altcha`, `validate` (Zod). Los pasos `auth`, `rbac`, `csrf` y `audit` quedan como interfaz para WP4.
  4. `src/core/adapters/`: `mail/` (interfaz + Resend + modo prueba que escribe en memoria), `storage/` (interfaz + R2 + local para tests), `captcha/` (ALTCHA: reto y verificación con anti-replay). `embeds/`: solo interfaz (ver R-17).
  5. `src/core/media/variants.ts`: Strategy de variantes de imagen con `sharp` (anchos y formatos de la web actual).
  6. `src/core/events/bus.ts` + `types.ts` (catálogo de eventos: `content.saved`, `content.deleted`, `news.published`, `publish.requested`) y suscriptor `DeployHook` con debounce (ver R-09).
  7. `src/pages/api/altcha/challenge.ts`.
  8. Añadir a `.env.example` las variables nuevas.
- **Dependencias**: WP0.
- **Aceptación**:
  - Unitarios: pipeline (orden, cortocircuito, errores genéricos), rate limit, ALTCHA (reto válido, caducado, repetido), BaseRepository contra Postgres de test, variantes de imagen, EventBus, debounce.
  - La web pública se construye sin acceso a la BD (con `SeedSource`) (RNF-10).
  - Ningún módulo importa un proveedor concreto: solo las interfaces de adaptador.
  - QA: `GET /api/altcha/challenge` no pone cookies; rate limit devuelve 429.
  - VC: sin contenido nuevo; revisa que `seed.ts` no altera datos de las semillas.
- **Cubre**: RF-34 (EventBus, deploy hook), RF-35 (variantes, almacenamiento), RNF-05 (validación, rate limit), RNF-09, RNF-10; base de RF-13, RF-23, RF-12.

### WP4 · Cuentas y seguridad
- **Responsable**: C. **Rama**: `feat/wp4-cuentas`.
- **Objetivo**: cuentas del panel con invitación, verificación, contraseña, 2FA, sesiones, roles y auditoría, y la API del panel.
- **Tareas**:
  1. `src/core/db/schema/accounts.ts`: `users`, `invitations`, `sessions`, `recovery_codes`, `password_resets`, `audit_log` + migración.
  2. `src/core/auth/`: `passwords.ts` (argon2id, mínimo 12, comprobación de filtraciones por k-anonimato), `totp.ts` (otpauth, secreto cifrado AES-GCM), `crypto.ts`, `sessions.ts` (rotación de id, `__Host-a49_session` HttpOnly Secure SameSite=Strict, 12 h inactividad / 7 días máximo, revocables), `invitations.ts` (token con hash, 48 h, un uso), `recovery.ts` (10 códigos; token de reset 30 min que cierra todas las sesiones), bloqueo progresivo.
  3. Pasos de pipeline `auth`, `rbac` (Proxy sobre repositorios; matriz de permisos ver R-14), `csrf` (sin segunda cookie, ver R-08), `audit`.
  4. Correos: aviso de inicio de sesión desde dispositivo nuevo y de cambio de contraseña (vía `MailAdapter`).
  5. API de cuentas: `/api/auth/login`, `/api/auth/2fa`, `/api/auth/logout`, `/api/auth/password/forgot`, `/api/auth/password/reset`, `/api/auth/invite/accept`, `/api/account/sessions[/id]`, `DELETE /api/account`.
  6. API del panel **[Propuesta JP, ver R-05]**: `/api/admin/[module]` y `/api/admin/[module]/[id]` genéricos sobre el registro, `/api/admin/media` (sube y genera variantes), `/api/admin/publish`, `/api/admin/users`, `/api/admin/audit`.
  7. Pantallas mínimas de acceso en `src/pages/admin/` (login, 2FA, aceptar invitación con QR y códigos, olvidé / restablecer contraseña) con componentes de `ui/` **[Propuesta JP, ver R-04]**.
  8. `src/middleware.ts`: carga la sesión solo en `/admin` y `/api/admin`, `/api/account`.
- **Dependencias**: WP1 (componentes de formulario), WP3.
- **Aceptación**:
  - Unitarios: hash y verificación, política de contraseña, TOTP (ventana), cifrado del secreto, caducidad y un solo uso de invitación, reset y códigos de recuperación, bloqueo progresivo, rotación y expiración de sesión, rbac por rol, csrf.
  - Errores genéricos (no revelan si el correo existe). Ningún secreto en el repo.
  - QA: e2e CU-12, CU-13 (incluida la recuperación), CU-19 por API; fuerza bruta (bloqueo y 429), CSRF rechazado, tokens caducados y reutilizados rechazados, cookie con atributos exactos, `Set-Cookie` nunca fuera de `/admin` y `/api`.
  - VC: textos de las pantallas y correos con fuente o aprobados por el usuario (ver R-12).
- **Cubre**: RF-31, RF-37, RF-30 (API), RF-35 (endpoint), RF-44 (API de `settings`), RNF-05 (CSRF), RNF-06, RNF-08 (cookie del panel); CU-12, CU-13, CU-19, CU-18 (API).

### WP5 · Páginas en español y paridad (fase 0)
- **Responsable**: A. **Rama**: `feat/wp5-paridad`.
- **Objetivo**: la web pública en español con semillas, visualmente igual a la actual, ya sobre la nueva arquitectura.
- **Tareas**:
  1. `src/pages/[...lang]/index.astro` (portada: logo completo grande + "Desliza", fundido de entrada, zoom + desvanecido al hacer scroll, altura máxima 950 px, todo visible sin animar en viewports de más de 2000 px de alto) + secciones de portada del registro (Composite). Borra la `src/pages/index.astro` provisional.
  2. `src/pages/[...lang]/[...path].astro`: página única que resuelve las rutas de los módulos visibles del registro.
  3. `src/pages/404.astro`.
  4. Menú a pantalla completa (módulos visibles + idioma), rayas laterales con las secciones de la página, pie mínimo (redes, idioma, legal), botón volver arriba, View Transitions y prefetch en `BaseLayout`.
  5. `components/` de los módulos de la oleada 2: `src/modules/members/components/`, `src/modules/concerts/components/`, `src/modules/press/components/` (vistas de listado, ficha y sección de portada, con los nombres de archivo que fija el contrato de WP0) **[Propuesta JP]**.
  6. Módulo `src/modules/contact/` parte estática: `index.ts`, `routes.ts`, `components/ContactPage.astro` (texto de contacto, chips de redes y Linktree, "Ver correo").
  7. Reparto de los textos actuales en páginas según decida el usuario (ver R-03).
- **Dependencias**: WP1, WP2 (WP6 en paralelo: se integran por el contrato de componentes).
- **Aceptación**:
  - Capturas de paridad a 1440, 1024, 768 y 375 px frente a `main` aprobadas por el JP.
  - QA: axe en cada página, teclado completo en el menú, viewport 1024×6000 sin contenido oculto, cero cookies y sin `Set-Cookie`, el HTML no contiene el correo, Lighthouse ≥ 95 y JS < 30 KB gzip por página, ningún módulo vacío en menú o portada.
  - VC: cada texto es idéntico al de `main:index.html` / dossier (sin acortar ni añadir), títulos sin números, sin elementos de diapositiva (sin líneas rojas separadoras, sin "Gracias", sin "Dossier de banda").
- **Cubre**: RF-01, RF-43, RF-13 (parte estática), RNF-01, RNF-02, RNF-03, RNF-04 (regla de viewport alto), RNF-15; CU-01 (vista).

### WP6 · Conciertos (con ICS), miembros y prensa
- **Responsable**: B. **Rama**: `feat/wp6-conciertos-miembros-prensa`.
- **Objetivo**: los tres módulos de contenido de la fase 0, completos salvo sus vistas.
- **Tareas**:
  1. `src/modules/concerts/`: `repository.ts`, `routes.ts` (`/conciertos`, `/conciertos/[slug]`), `jsonld.ts` (MusicEvent con ofertas solo si es futuro), `admin.ts`, `events.ts`, `i18n.json`, `index.ts` con `isVisible()` y `homeSection` (próximo concierto).
  2. ICS: `src/pages/conciertos/[slug].ics.ts` (uno por concierto) y `src/pages/conciertos.ics.ts` (feed suscribible) **[rutas exactas: Propuesta JP]**.
  3. `src/modules/members/`: lo mismo para `/banda` y `/banda/[miembro]` (Person en JSON-LD), con la bio de la banda (ver R-03 y R-04b).
  4. `src/modules/press/`: lo mismo para `/prensa` (cita breve + enlace).
  5. Entradas de sitemap y JSON-LD de los tres módulos a través del registro.
- **Dependencias**: WP2, WP3.
- **Aceptación**:
  - Unitarios: clasificación próximos / anteriores, ICS válido (RFC 5545, zona horaria), `isVisible()` de cada módulo con y sin contenido, JSON-LD de cada tipo.
  - Un concierto pasado pierde "Entradas" y `offers`.
  - QA: e2e CU-01 y CU-02; validación de resultados enriquecidos de MusicEvent; módulo sin contenido no aparece en menú, rutas, sitemap ni JSON-LD.
  - VC: fechas, salas, ciudades, precios, enlaces, miembros, instrumentos y citas de prensa con fuente; listado de conciertos con cartel + fecha + sala + ciudad (+ Entradas si es futuro).
- **Cubre**: RF-02, RF-03, RF-04, RF-05, RF-11, RF-40 (Person, MusicEvent), RNF-04; CU-01, CU-02, CU-21.

### Hito 1 · Paridad en producción
- QA: batería completa de WP5 sobre `develop` + prueba de resultados enriquecidos + `hreflang`.
- VC: informe completo de datos y fuentes.
- JP: revisión de arquitectura y duplicación.
- Usuario: revisa la vista previa de Vercel y aprueba la integración en `main` (ver R-18).

### WP7 · Panel genérico y media
- **Responsable**: A. **Rama**: `feat/wp7-panel`.
- **Objetivo**: interfaz del panel que funciona para cualquier módulo registrado sin código específico por módulo.
- **Tareas**:
  1. `src/pages/admin/index.astro` y `src/pages/admin/[module]/[[id]].astro`: listado y formulario genéricos (islas Preact) generados desde el `schema.ts` del módulo con `FieldFactory`, contra la API de WP4.
  2. `src/admin/` (islas y componentes del panel): gestión de media (subida, alt `{es, en}`, crédito, variantes), módulos (activar, desactivar, ordenar), usuarios e invitaciones (solo admin), auditoría (solo admin), "mis sesiones" y borrar cuenta, botón publicar.
  3. Acciones específicas que declare un módulo en `admin.ts` (p. ej. exportar suscriptores, enviar aviso) como punto de extensión genérico.
  4. Ajuste visual de las pantallas de acceso de WP4 si hace falta.
- **Dependencias**: WP4, WP5.
- **Aceptación**:
  - Añadir un campo al `schema.ts` de un módulo aparece en su formulario sin tocar el panel (test).
  - Sin `localStorage` ni cookies propias; solo la de sesión.
  - QA: e2e CU-14, CU-15, CU-17, CU-18, CU-19 (UI); axe y teclado en el panel; un editor no ve usuarios ni auditoría.
  - VC: ningún texto de interfaz sin aprobar (ver R-12).
- **Cubre**: RF-30, RF-35 (UI), RF-37 (UI), RF-44 (UI), RF-31 (UI de usuarios y sesiones); CU-14, CU-15, CU-17, CU-18, CU-19.

### WP8 · Contacto, contratación, newsletter, cron y purgas
- **Responsable**: C. **Rama**: `feat/wp8-formularios-newsletter`.
- **Objetivo**: los formularios públicos y los procesos automáticos de datos personales.
- **Tareas**:
  1. `src/modules/contact/`: `schema.ts` (motivos, ver R-12), `components/ContactForm.astro` (con `FieldFactory`, ALTCHA y honeypot), y `src/pages/api/contact.ts`: correo a la banda con `reply-to`, sin guardar en BD, alternativa si falla ("Ver correo" / Linktree).
  2. `src/modules/booking/` **[Propuesta JP: módulo propio dentro de EPK o contacto, ver R-12]**: esquema estructurado, formulario y `src/pages/api/booking.ts` (correo a la banda + acuse al solicitante).
  3. `src/modules/newsletter/` (`audience` pública para el formulario y acciones de panel): `src/core/db/schema/subscribers.ts` + migración, `src/pages/api/newsletter/{index,confirm,unsubscribe}.ts` (pending con consentimiento y versión del texto, confirmación, baja en un clic RFC 8058, misma respuesta ante duplicados), página `/newsletter/confirmar`, `src/pages/api/admin/newsletter/send.ts`, exportación, borrado a petición, suscriptor al evento `news.published` para CU-16.
  4. `src/core/privacy/retention.ts`: Strategy de purga por tipo de dato con los plazos del diseño (pending 7 días, bajas → hash en lista de supresión, `audit_log` 12 meses, sesiones caducadas 30 días, `rate_limits` 24 h) y los que fije el usuario (ver R-07).
  5. `src/pages/api/cron/daily.ts` (con secreto): reconstrucción diaria (deploy hook) y purgas. Cron diario en `vercel.json`.
- **Dependencias**: WP3, WP4; WP7 en paralelo (las acciones de suscriptores se exponen por el punto de extensión de `admin.ts`).
- **Aceptación**:
  - Unitarios: esquemas, cada estrategia de purga con fechas límite, flujo de estados del suscriptor, cabeceras List-Unsubscribe.
  - Los mensajes de contacto y contratación no se escriben en ninguna tabla (test).
  - QA: e2e CU-06, CU-07, CU-11, CU-20 con correo en modo prueba y ALTCHA real; formularios sin cookies; ALTCHA repetido rechazado; rate limit; fallo del proveedor muestra la alternativa.
  - VC: textos de formularios, consentimiento y correos con fuente o aprobación del usuario; destinatario correcto.
- **Cubre**: RF-12, RF-13 (formulario), RF-23, RF-32, RF-33, RNF-07 (consentimiento, plazos), RNF-08 (antispam sin cookies), RNF-10 (alternativa); CU-06, CU-07, CU-11, CU-16 (envío), CU-20.

### WP9 · EPK, galerías y noticias
- **Responsable**: B. **Rama**: `feat/wp9-epk-galeria-noticias`.
- **Objetivo**: los módulos restantes del MVP, completos con sus vistas (A no tiene páginas en la oleada 3).
- **Tareas**:
  1. `src/modules/epk/`: `/epk` con bio corta y larga y botón copiar, cifras y vídeo solo si existen; kit de prensa (fotos HD, logo, dossier PDF, sueltos o ZIP, ver R-13); rider, stage plot y hospitality con versión y fecha, solo los aprobados (`epk_assets`).
  2. `src/modules/gallery/`: `/galeria`, `/galeria/[slug]`, visor de `ui/`, crédito y alt; enlace desde la ficha de concierto (`gallery_id`).
  3. `src/modules/news/`: `/noticias`, `/noticias/[slug]` (NewsArticle), RSS por idioma (`src/pages/[...lang]/noticias/rss.xml.ts` o equivalente con slug traducido), sección de portada "última noticia", emite `news.published`.
  4. Fachada de embeds solo si hay vídeo aprobado (ver R-17).
- **Dependencias**: WP2, WP3, WP6 (ficha de concierto), WP1 (visor).
- **Aceptación**:
  - Unitarios: visibilidad de cada módulo y de cada recurso EPK, RSS válido, JSON-LD NewsArticle, versión y fecha de los riders.
  - QA: e2e CU-04, CU-05, CU-09, CU-10; descargas con nombre y tipo correctos; módulos sin contenido no aparecen; axe en el visor.
  - VC: bios idénticas al dossier (corta y larga con fuente), créditos de foto, documentos solo los aprobados por la banda, noticias con fuente.
- **Cubre**: RF-09, RF-10, RF-20, RF-21, RF-22, RF-40 (NewsArticle), RF-01 (última noticia); CU-04, CU-05, CU-09, CU-10, CU-15 (vista), CU-16 (publicación), CU-17 (vista).

### WP10 · Inglés y OG
- **Responsable**: B. **Rama**: `feat/wp10-ingles-og`.
- **Objetivo**: páginas `/en/…` generadas solo donde la banda haya escrito el inglés, e imagen OG por concierto.
- **Tareas**:
  1. Activar la generación `/en/…` con slugs traducidos en `routes.ts` y el selector de idioma (misma página o índice).
  2. Cargar en `en.json` y en los `i18n.json` los textos que entregue la banda (ninguno inventado).
  3. Sitemap EN, `hreflang` recíproco, RSS EN.
  4. `src/core/seo/og-image.ts`: imagen OG por concierto en build (a partir del cartel).
- **Dependencias**: WP2, WP6, WP9.
- **Aceptación**:
  - Sin textos en inglés, no existe ninguna ruta `/en/` ni aparece en sitemap o `hreflang` (test).
  - QA: e2e CU-08; validación de `hreflang`; OG de un concierto apunta a su imagen.
  - VC: cada texto en inglés procede de la banda (fuente registrada).
- **Cubre**: RF-15 (EN), RF-41 (OG por concierto), RNF-13; CU-08, CU-21.

### WP11 · Legal y endurecimiento de CSP
- **Responsable**: C. **Rama**: `feat/wp11-legal-csp`.
- **Objetivo**: páginas legales con los datos del usuario y CSP estricta.
- **Tareas**:
  1. `src/modules/legal/`: `/aviso-legal`, `/privacidad`, `/cookies` con el texto aprobado por el usuario y los datos del titular (LSSI art. 10). Enlaces en el pie.
  2. CSP con hashes en `vercel.json` / cabeceras de Astro: sin `unsafe-inline` en scripts; `form-action` ajustado a los formularios propios; HSTS.
  3. Registro de actividades de tratamiento y procedimiento de brechas en `docs/` (lo redacta el JP con los datos del usuario; C aporta la lista técnica de tratamientos, plazos y proveedores).
- **Dependencias**: WP8 (formularios y tratamientos cerrados), WP7, WP9.
- **Aceptación**:
  - QA: ninguna violación de CSP en consola en todas las páginas y en el panel; cabeceras verificadas; formularios siguen funcionando; Lighthouse sin regresión.
  - VC: titular, NIF y correo de contacto legal tal como los da el usuario; la política de cookies declara solo `__Host-a49_session`.
- **Cubre**: RF-42, RNF-05 (CSP, HSTS), RNF-07 (información y registro), RNF-08 (declaración).

### Tarea A de la oleada 4 · Pulido de fluidez (sin número en el diseño)
- **Responsable**: A. **Rama**: `feat/wp-a4-fluidez` **[nombre: Propuesta JP, ver R-01]**.
- **Tareas**: medir y ajustar View Transitions, prefetch, LCP, CLS, INP y JS por página; solo archivos de A (`src/ui/`, `src/client/`, `src/styles/`, `src/layouts/`).
- **Aceptación**: QA: Lighthouse ≥ 95 y umbrales de RNF-01 en todas las páginas, sin regresión de paridad ni de a11y.
- **Cubre**: RNF-01, RNF-02.

### Hito 2 · MVP
- QA: todos los CU del MVP, axe, Lighthouse CI, 1024×6000, cero cookies, correo ausente, módulos vacíos ocultos, seguridad de cuentas, capturas de paridad.
- VC: informe completo. JP: revisión final. Usuario: vista previa y aprobación para `main`.

---

## 2. Matriz de trazabilidad (MVP)

WP principal en negrita; el resto colabora.

| Requisito | WP |
|---|---|
| RF-01 Inicio | **WP5**, WP6 (próximo concierto), WP9 (última noticia) |
| RF-02 Banda | **WP6**, WP5 (vistas) |
| RF-03 Conciertos | **WP6**, WP2 (`concertStatus`), WP5 (vistas) |
| RF-04 Ficha de concierto | **WP6**, WP5 (vista), WP9 (galería enlazada) |
| RF-05 ICS | **WP6** |
| RF-09 Galerías | **WP9**, WP1 (visor), WP7 (subida) |
| RF-10 Noticias + RSS | **WP9**, WP10 (RSS EN) |
| RF-11 Prensa | **WP6**, WP5 (vistas) |
| RF-12 Newsletter | **WP8** |
| RF-13 Contacto | **WP8** (formulario), WP5 (página estática), WP1 ("Ver correo") |
| RF-15 ES/EN | **WP2**, **WP10** |
| RF-20 `/epk` | **WP9**, WP1 (copiar) |
| RF-21 Kit de prensa | **WP9**, WP7 (subida) |
| RF-22 Rider, stage plot, hospitality | **WP9**, WP7 (sustitución) |
| RF-23 Contratación | **WP8** |
| RF-30 Panel | **WP7** (UI), WP4 (API) |
| RF-31 Cuentas | **WP4**, WP7 (UI usuarios y sesiones) |
| RF-32 Correo sin BD | **WP8** |
| RF-33 Suscriptores | **WP8**, WP7 (UI genérica) |
| RF-34 Publicación automática | **WP3** (EventBus, deploy hook), WP2 (generadores), WP4 (`/api/admin/publish`), WP6/WP9/WP10 (ICS, RSS, OG) |
| RF-35 Imágenes con variantes | **WP3** (Strategy, storage), WP4 (endpoint), WP7 (UI) |
| RF-37 Auditoría | **WP4**, WP7 (UI) |
| RF-40 JSON-LD | **WP2**, WP6, WP9 |
| RF-41 SEO por página | **WP2**, WP10 (OG por concierto) |
| RF-42 Legal | **WP11** |
| RF-43 404 | **WP5** |
| RF-44 Módulos | **WP0** (registro), WP2 (visibilidad), WP4 (API), WP7 (UI) |
| RNF-01 Rendimiento | **WP5**, tarea A-O4, WP0 (Lighthouse CI) |
| RNF-02 Fluidez | **WP1**, WP5, tarea A-O4 |
| RNF-03 Accesibilidad | **WP1**, WP5, WP7, WP0 (axe en CI) |
| RNF-04 SEO | **WP2**, WP5 (viewport alto), WP6 |
| RNF-05 Seguridad web | **WP11** (CSP, HSTS), WP0 (cabeceras), WP3 (Zod, rate limit), WP4 (CSRF) |
| RNF-06 Seguridad de cuentas | **WP4** |
| RNF-07 Protección de datos | **WP8** (consentimiento, plazos, purgas), WP11 (información, registro), WP4 (minimización en cuentas) |
| RNF-08 Cookies | **WP1** (cliente sin almacenamiento), WP4 (cookie de sesión), WP8 (ALTCHA), WP0 (check en CI), WP11 (política) |
| RNF-09 Coste | **WP3** (adaptadores) |
| RNF-10 Disponibilidad | **WP3** (build sin BD), WP8 (alternativa en formularios) |
| RNF-11 Mantenibilidad | **WP0** (TS estricto, registro), todos |
| RNF-12 Calidad | **WP0** (CI), QA en todos |
| RNF-13 i18n | **WP2**, WP1, WP10 |
| RNF-14 Veracidad | **VC** en todos, WP0 (`docs/fuentes.md`), WP2 (semillas) |
| RNF-15 Marca | **WP5**, WP1 |
| CU-01 | **WP6**, WP5 |
| CU-02 | **WP6** |
| CU-04 | **WP9** |
| CU-05 | **WP9** |
| CU-06 | **WP8** |
| CU-07 | **WP8** |
| CU-08 | **WP2**, WP10 |
| CU-09 | **WP9** |
| CU-10 | **WP9** |
| CU-11 | **WP8** |
| CU-12 | **WP4**, WP7 |
| CU-13 | **WP4** |
| CU-14 | **WP7**, WP4, WP3 |
| CU-15 | **WP7**, WP9 |
| CU-16 | **WP7**, WP9, WP8 |
| CU-17 | **WP7**, WP9 |
| CU-18 | **WP7**, WP4 |
| CU-19 | **WP4**, WP7 |
| CU-20 | **WP8**, WP2, WP3 |
| CU-21 | **WP2**, WP6, WP10 |

Fuera del MVP (no se construyen): RF-06/07/08 (latentes), RF-36, RF-38 (futuro). El registro de WP0 admite `audience: 'admin'` para RF-38 sin rehacer nada.

---

## 3. Mapa de archivos

### 3.1 Archivos compartidos: dueño y forma de integrarse

| Archivo | Dueño | Cómo se integran los demás |
|---|---|---|
| `package.json`, lockfile | C (WP0) | WP0 instala todas las dependencias del diseño. Si un WP necesita otra, la añade en un commit aislado `chore(deps)`; el orquestador regenera el lockfile al integrar. |
| `astro.config.mjs` | C (WP0) | Configuración final desde WP0 (adaptador, Preact, prefetch). Cambios posteriores: petición al orquestador, nunca dos ramas a la vez. |
| `tsconfig.json`, `eslint.config.js`, `vitest.config.ts`, `playwright.config.ts`, `lighthouserc.json`, `.github/workflows/ci.yml` | C (WP0) | Solo el dueño los cambia. |
| `vercel.json` | C | WP0 (cabeceras), WP8 (cron), WP11 (CSP). Todos de C, en oleadas distintas. |
| `.env.example` | C | WP3, WP4, WP8 añaden variables. B y A no la tocan. |
| `src/core/modules.ts` | C (WP0) | Descubrimiento por `import.meta.glob`: un módulo nuevo es una carpeta; nadie edita este archivo para registrarse. |
| `src/core/i18n/index.ts`, `es.json`, `en.json` | B (WP2) | A escribe sus claves en `src/ui/i18n.json`; cada módulo, en su `i18n.json`. `t()` los fusiona. |
| `src/core/seo/Seo.astro` | B (WP2) | WP0 fija las props; A lo usa en `BaseLayout` sin tocarlo. |
| `src/core/content/ContentService.ts` | B (WP2) | WP0 define `ContentSource`; C implementa `DbSource` en `src/core/repo/`. |
| `src/core/config/site.ts` | B (desde WP2; lo crea C en WP0) | Única fuente de datos de la banda. Los cambios de datos pasan por el VC. |
| `src/core/db/schema/*`, `src/core/db/migrations/` | C | Un archivo de esquema por área. B no genera migraciones: pide columnas a C. |
| `src/layouts/BaseLayout.astro` | A | Los demás solo lo usan. |
| `src/modules/<m>/` de la oleada 2 | B, salvo `components/` | `components/` de members, concerts y press: A (WP5). Contrato de nombres de vistas fijado en WP0. |
| `src/modules/contact/` | A (WP5, parte estática) → C (WP8, formulario) | Oleadas distintas; C añade `schema.ts`, `ContactForm.astro` y amplía `index.ts`. |
| `docs/` | JP | `docs/fuentes.md`: VC. ADR y registro de tratamientos: JP. |
| `tests/e2e/` | QA | Un archivo por CU: `tests/e2e/cu-XX-nombre.spec.ts`. Los programadores no los editan. |

### 3.2 Archivos por WP

| WP | Crea o modifica | No toca |
|---|---|---|
| WP0 (C) | raíz (configs, `package.json`, `vercel.json`, `.env.example`, `.gitignore`), `public/`, `.github/`, `tests/checks/`, `src/core/{modules.ts,env.ts}`, esqueletos de `src/core/{i18n/index.ts,seo/Seo.astro,content/ContentService.ts,config/site.ts}`, `src/pages/index.astro` provisional | — |
| WP1 (A) | `src/styles/`, `src/ui/` (incl. `ui/form/`, `ui/i18n.json`), `src/client/`, `src/layouts/` | `src/core/`, `src/modules/`, `src/pages/` |
| WP2 (B) | `src/core/{i18n,seo,domain,content}/`, `src/core/config/site.ts`, `src/modules/{members,concerts,press}/schema.ts`, `src/pages/sitemap*.xml.ts`, `src/pages/robots.txt.ts`, retira `public/robots.txt` y `public/sitemap.xml` | `src/ui/`, `src/core/{db,repo,http,adapters,events,media}/` |
| WP3 (C) | `src/core/{db,repo,http,adapters,events,media}/`, `src/pages/api/altcha/`, `.env.example` | `src/core/{i18n,seo,domain,content}/`, `src/ui/` |
| WP5 (A) | `src/pages/[...lang]/{index,[...path]}.astro`, `src/pages/404.astro`, `src/layouts/`, `src/ui/`, `src/client/`, `src/modules/{members,concerts,press}/components/`, `src/modules/contact/` (estático); borra `src/pages/index.astro` | resto de archivos de `src/modules/`, `src/core/` |
| WP6 (B) | `src/modules/{members,concerts,press}/` salvo `components/`, `src/pages/conciertos*.ics.ts`, semillas | `components/` de esos módulos, `src/ui/`, `src/core/db/` |
| WP4 (C) | `src/core/auth/`, `src/core/http/steps/{auth,rbac,csrf,audit}.ts`, `src/core/db/schema/accounts.ts` + migración, `src/middleware.ts`, `src/pages/api/{auth,account,admin}/`, `src/pages/admin/{login,2fa,invitacion,recuperar,restablecer}.astro` | `src/ui/`, `src/modules/` |
| WP7 (A) | `src/pages/admin/` (salvo las de acceso, que solo retoca), `src/admin/`, `src/ui/` | `src/pages/api/`, `src/core/` |
| WP8 (C) | `src/modules/{contact (formulario),booking,newsletter}/`, `src/core/db/schema/subscribers.ts` + migración, `src/core/privacy/`, `src/pages/api/{contact,booking,newsletter,cron}/`, `src/pages/api/admin/newsletter/`, `vercel.json` (cron) | `src/pages/admin/`, `src/admin/` |
| WP9 (B) | `src/modules/{epk,gallery,news}/` completos, RSS | `src/ui/` (pide cambios a A), `src/pages/admin/` |
| WP10 (B) | `src/core/i18n/`, `i18n.json` de módulos, `src/core/seo/og-image.ts`, sitemap | `src/ui/` |
| WP11 (C) | `src/modules/legal/`, `vercel.json`, configuración CSP | `src/ui/` |
| A-O4 (A) | `src/ui/`, `src/client/`, `src/styles/`, `src/layouts/` | `src/modules/legal/`, `src/core/` |

Choques previstos dentro de una oleada: ninguno con este mapa. Si un WP necesita tocar un archivo de otro dueño, lo pide al orquestador; no lo edita.

---

## 4. Definición de terminado (todos los WP)

1. Rama `feat/wpN-…` creada desde `develop`; toca solo los archivos de su fila en §3.
2. `lint`, `typecheck`, `test` y `build` en verde en local y en CI; e2e de los CU del WP en verde; axe sin fallos; Lighthouse CI con los umbrales de RNF-01 en las páginas que existan.
3. Tests unitarios de toda la lógica nueva (dominio, builders, pipeline, auth, retención) junto al código.
4. Sin duplicación: estilos solo desde `tokens.css` y `ui/`; datos de la banda solo desde `site.ts`; reglas solo en `domain/`; head solo con `SeoBuilder`; formularios solo desde `schema.ts` + `FieldFactory`; ningún texto fijo en componentes.
5. Patrones del diseño respetados (registro, Specification, Repository, Adapter, Builder, Factory, Observer, Chain, Proxy); ningún módulo importa un proveedor concreto.
6. Reglas del brief: texto idéntico con fuente, nada que no exista, cero cookies en la web pública, correo nunca en HTML ni JSON-LD, desambiguación (`alternateName`, nunca "A-49 Sevilla"), sin traducciones propias, `prefers-reduced-motion`, fotos sin cambiar.
7. Seguridad: entrada validada con Zod en servidor, sin secretos en el repo (solo `.env.example`), errores genéricos.
8. Repo limpio: sin `.claude/`, `launch.json`, páginas de prueba ni notas; temporales fuera del repo; servidores locales parados.
9. Commits pequeños, en español, terminados en `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`; sin push, sin `--force`, sin reescribir historial.
10. QA apto, VC apto y revisión del JP antes de que el orquestador integre en `develop`.

---

## 5. Riesgos, huecos y decisiones abiertas

Huecos o contradicciones del diseño (no resueltos aquí; los marcados **[Propuesta JP]** arriba siguen la propuesta salvo que se decida otra cosa):

- **R-01** La oleada 4 incluye "A: pulido de fluidez" sin número de WP ni rama. Propuesta: tarea `feat/wp-a4-fluidez`.
- **R-02** El VC es "solo lectura salvo `docs/fuentes.md`", pero la oleada 0 le asigna también las semillas. Propuesta: B escribe las semillas en WP2 a partir de `docs/fuentes.md` y el VC las verifica.
- **R-03** El diseño no dice dónde va cada texto de la web actual en la estructura de varias páginas: "La banda", "Seis formas de entender la música", "Un sonido en construcción", "Del ensayo al escenario", "El primer paso" (con la cita de Bolosur) y "Nos vemos en directo". Tampoco qué significa "paridad visual" (RNF-15) cuando la web pasa de una página a varias. Decide el usuario antes de WP5.
- **R-04** Las pantallas de acceso (login, 2FA, invitación, recuperación) son UI del panel (A, WP7, oleada 3), pero WP4 (C, oleada 2) las necesita para probar CU-12 y CU-13. Propuesta: C las hace mínimas en WP4 con componentes de `ui/`.
- **R-04b** RF-02 pide una ficha por miembro (`/banda/[miembro]`), pero hoy de cada miembro solo hay nombre, instrumento y foto. Con la regla "no enseñar lo que no existe", ¿se generan esas páginas antes de que haya bios individuales?
- **R-05** Ningún WP del diseño nombra la API genérica del panel (`/api/admin/[module]`, `media`, `publish`, `users`, `audit`). Propuesta: WP4 (C).
- **R-06** Duplicación de esquemas: el diseño hace de Zod la única fuente de tipos, pero Drizzle también define las columnas. Hay que decidir cómo se derivan uno de otro (por ejemplo `drizzle-zod` o campos JSONB) antes de WP3.
- **R-07** Al modelo de datos le faltan piezas: tabla de lista de supresión (hash del correo de las bajas); estado "pendiente de 2FA" de la sesión entre `/login` y `/2fa`; definición y dato de "dispositivo nuevo" (solo existe `ua_summary`); plazos de conservación de `invitations`, `password_resets`, `recovery_codes`, `altcha_used` y de los usuarios con `deleted_at` (y sus entradas de auditoría).
- **R-08** CSRF sin segunda cookie (regla de una sola cookie): el diseño no dice el mecanismo. Opciones: token sincronizador guardado en la sesión, comprobación de `Origin`, o ambas.
- **R-09** El debounce de 60 s del deploy hook no tiene dónde vivir en serverless (sin proceso persistente) y el cron de Vercel Hobby es diario. Hay que definir el mecanismo (estado en BD + petición diferida, o publicar al pulsar "Publicar").
- **R-10** Resend exige un dominio verificado para enviar a terceros y `a49epk.vercel.app` no se puede verificar. Sin dominio propio no funcionan invitaciones (WP4), recuperación, newsletter ni acuses (WP8). Además, el plan gratuito limita los envíos diarios y mensuales.
- **R-11** Cloudflare puede pedir un método de pago para activar R2 aunque se quede en la capa gratuita.
- **R-12** Textos que no están en el dossier ni en la web actual y que el MVP necesita: motivos del formulario de contacto, campos de la solicitud de contratación, etiquetas y errores de formularios, texto de consentimiento (con versión), correos transaccionales (invitación, verificación, aviso de inicio de sesión, recuperación, confirmación y baja de newsletter, acuse de contratación), pantallas del panel y textos legales. La regla "no añadir textos por iniciativa propia" impide redactarlos sin aprobación: ¿quién los redacta y quién los aprueba? Tampoco está claro si contratación es un módulo propio o parte de EPK o contacto.
- **R-13** RF-21: no está definido si el ZIP del kit de prensa se genera en el build o bajo demanda. Además, las funciones de Vercel limitan el tamaño del cuerpo (unos 4,5 MB) y la duración: las fotos HD y los PDF necesitarán subida directa a R2 con URL firmada.
- **R-14** No hay matriz de permisos por rol: solo consta que usuarios y auditoría son "solo admin". Falta decidir qué puede hacer un editor (activar módulos, publicar, newsletter, borrar contenido).
- **R-15** CSP estricta con hashes (WP11) frente a: scripts que inyecta el `ClientRouter` de View Transitions, el widget ALTCHA (web component y worker) y las islas Preact. Además, el presupuesto de 30 KB de JS. Propuesta a validar en WP1 o WP5: View Transitions nativas entre documentos (CSS) en lugar del router de cliente.
- **R-16** Confirmar la newsletter con `GET /api/newsletter/confirm` permite que los escáneres de correo confirmen solos, y RFC 8058 exige POST para la baja en un clic. Propuesta: la página `/newsletter/confirmar` confirma con un POST.
- **R-17** El EmbedFacade (vídeo del EPK, RF-20 "solo si existe") no tiene WP. Solo se construye si hay vídeo aprobado (WP9).
- **R-18** Hito 1: no está definido si producción recibe solo la web estática (contenido desde semillas) o también `/api` y `/admin` de WP4, que necesitan las variables de entorno y la BD en producción. Tampoco cuándo pasa el contenido de semillas a BD (lo natural es tras WP7).
- **R-19** El brief fija el listado de conciertos (cartel + fecha + sala + ciudad + Entradas); la ficha (RF-04) añade precios, bandas invitadas, setlist, crónica y galería. Hay que confirmar que esos campos se muestran solo en la ficha.
- **R-20** El plan Hobby de Vercel es para uso no comercial; las contrataciones (RF-23) se pueden considerar uso comercial. La salida prevista es Cloudflare Pages.
- **R-21** Los textos de interfaz en inglés (menú, botones, "Desliza") también caen bajo "el inglés lo escribe la banda": sin ellos no hay páginas `/en/`.
- **R-22** La URL canónica depende del dominio (pendiente). `site.ts` es la única fuente; cambiar de dominio obliga a reconstruir y a reenviar el sitemap a Search Console.

Decisiones para el usuario: R-03, R-04b, R-10 (dominio), R-12, R-14, R-18, R-19, R-21, más los datos de §6. Decisiones técnicas que cierra el JP con el orquestador: R-01, R-02, R-04, R-05, R-06, R-07, R-08, R-09, R-13, R-15, R-16, R-17.

---

## 6. Datos y materiales que hay que pedir al usuario

| Dato o material | Lo necesita | Oleada |
|---|---|---|
| Reparto de los textos actuales en páginas (R-03) y si hay fichas de miembro (R-04b) | WP5, WP6 | 2 |
| Datos de los conciertos que falten (horas de puertas, precios, bandas invitadas, enlace al mapa) y otras menciones de prensa, si las hay | WP6 (VC) | 2 |
| Dominio propio (o confirmar que se pospone el correo saliente) | WP4, WP8 | 2 |
| Cuentas en Neon, Cloudflare R2, Resend y variables en Vercel (las crea el usuario; los agentes no) | WP3 (integración), WP4 | 1-2 |
| Correos de las primeras cuentas del panel y su rol | WP4 (prueba), despliegue | 2-3 |
| Matriz de permisos admin / editor (R-14) | WP4 | 2 |
| Alcance de producción en el Hito 1 (R-18) | Hito 1 | 2 |
| Correo de destino de contacto y contrataciones | WP8 | 3 |
| Motivos de contacto, campos de contratación, textos de formularios, consentimiento y correos (R-12) | WP4, WP7, WP8 | 2-3 |
| Rider, stage plot y hospitality aprobados, con versión y fecha | WP9 | 3 |
| Bio corta y bio larga para `/epk`, fotos HD, logo y dossier PDF para el kit; vídeo si lo hay | WP9 | 3 |
| Galerías (fotos con crédito y alt) y noticias, si las hay | WP9 | 3 |
| Titular del aviso legal (nombre o asociación, NIF si lo hay, correo de contacto) | WP11 | 4 |
| Aprobación de los textos legales | WP11 | 4 |
| Textos en inglés (contenido e interfaz) | WP10 | 4 |
