# Backlog de la web de A-49

Documento de trabajo del equipo de agentes. La fuente de verdad es el diseño aprobado, con los cambios de `docs/adr/0001-arquitectura.md` y `docs/adr/0002-decisiones-usuario-y-riesgos.md` `docs/adr/0003-modelo-de-contenido-unico.md` y `docs/adr/0004-frontend-csp-y-desviaciones-de-wp1.md`; si se contradicen, manda el ADR más reciente. Este backlog reparte el trabajo en paquetes (WP) sin añadir requisitos. Las marcas **[JP]** son concreciones del jefe de proyecto.

- Roles: **A** = frontend/UI, **B** = contenido, SEO e i18n, **C** = backend y seguridad, **QA**, **VC** = verificador de contenido, **JP** = jefe de proyecto.
- Ramas: `main` (producción, no se toca), `develop` (integración, solo el orquestador), `feat/wpN-nombre` (una por WP, creada desde `develop`).
- Ciclo por WP: entrega con tests → QA y VC en paralelo → correcciones → revisión del JP → integración en `develop`.
- Sincronización: el orquestador hace merge de `main` en `develop` al empezar cada oleada y antes de integrar en `main`, porque el panel hace commits de media en `main` (ADR-0002 §1.2).

**Resumen de cambios de la versión 2 (ADR-0002)**:
- Correo pospuesto: `NullMailAdapter` + `capabilities.mail`.
- Media en el repo (`GitHubRepoStorage`) en lugar de R2.
- Textos nuevos con aprobación en `docs/textos-pendientes.md`.
- Hito 1 = portada de una página idéntica a la actual, solo estática.
- Reparto en páginas en el nuevo **WP13**; pulido de fluidez = **WP12**.
- Drizzle es la fuente del modelo (`drizzle-zod`).
- Plazos de conservación, matriz de permisos y CSRF definidos.

## 0. Oleadas

| Oleada | A | B | C | Otros | Depende de |
|---|---|---|---|---|---|
| 0 | — | — | WP0 base | JP: backlog. VC: `docs/fuentes.md` | — |
| 1 | WP1 UI y cliente | WP2 i18n, SEO, JSON-LD, Specification | WP3 datos, pipeline, adaptadores, EventBus | | WP0 |
| 2 | WP5 portada de una página (paridad) | WP6 conciertos, miembros, prensa, contacto (datos y secciones) | WP4 cuentas y seguridad | | WP1, WP2, WP3 |
| Hito 1 | | | | QA + VC + JP sobre `develop`; aprobación del usuario; a `main` solo la parte estática | |
| 3 | WP7 panel y media | WP13 reparto en páginas, después WP9 EPK, galerías y noticias | WP8 formularios, newsletter, cron, purgas | Usuario: aprueba el mapa de páginas (ADR-0002 §3) antes de WP13 | WP4, WP5, WP6 |
| 4 | WP12 fluidez | WP10 inglés y OG | WP11 legal y CSP | | WP7, WP8, WP9, WP13 |
| Hito 2 (MVP) | | | | QA completo + VC + JP; aprobación del usuario para `main` | |

---

## 1. Paquetes de trabajo

Convenciones (las fija WP0):
- Tests unitarios junto al código (`*.test.ts`). E2E de QA en `tests/e2e/`, un archivo por CU (`cu-XX-nombre.spec.ts`).
- Un módulo vive en `src/modules/<m>/` con `schema.ts`, `repository.ts`, `jsonld.ts`, `admin.ts`, `components/`, `routes.ts`, `events.ts`, `i18n.json` e `index.ts`.
- Los textos nuevos se registran en `docs/textos-pendientes.md`, en la sección del WP (ADR-0002 §1.3).

### WP0 · Base del proyecto
- **Responsable**: C. **Rama**: `feat/wp0-base`. En paralelo: JP `feat/wp0-backlog` y `feat/wp0-decisiones`; VC `feat/wp0-fuentes`.
- **Estado**: revisado por el JP el 2026-12-08 con resultado **CAMBIOS** (ver "Pendiente tras la revisión").
- **Objetivo**: un proyecto Astro vacío pero con todas sus herramientas, y los contratos que permiten a A, B y C trabajar en paralelo en la oleada 1 sin tocar los mismos archivos.
- **Tareas**:
  1. Estáticos actuales a `public/`. `index.html` fuera de la rama (sigue en `main`).
  2. `package.json` con las dependencias de las oleadas 1-2 y los scripts contrato:
     - Dependencias: astro, @astrojs/vercel, @astrojs/preact, preact, drizzle-orm, drizzle-kit, drizzle-zod, driver de Neon, sharp, altcha / altcha-lib, @node-rs/argon2, otpauth, @axe-core/playwright, @lhci/cli. Sin SDK de R2 ni de Resend.
     - Scripts: `dev`, `build`, `preview`, `check` (tipos), `lint`, `test`, `test:e2e`, `lhci`. `db:generate` y `db:migrate` llegan en WP3.
  3. `astro.config.ts`: adaptador de Vercel, salida estática con rutas bajo demanda (`prerender = false`) en `/api` y `/admin`, integración Preact, prefetch y `site` leído de `site.ts`.
  4. `tsconfig.json` estricto con alias `@core/*`, `@modules/*`, `@ui/*`. ESLint y Prettier.
  5. Vitest. Playwright con proyectos a 1440, 1024, 768 y 375 px, más 1024×6000. `lighthouserc.json` con los umbrales de RNF-01.
  6. `.github/workflows/ci.yml` en todas las ramas: lint → check → test → build → e2e (+axe) → Lighthouse CI.
  7. `vercel.json` con las cabeceras actuales y `regions: ["fra1"]`. `.gitignore` solo con artefactos estándar. `.env.example` (ADR-0002: sin `R2_*`, con `GITHUB_TOKEN`, `GITHUB_REPO` y `GITHUB_BRANCH`).
  8. Contratos (solo tipos y esqueletos):
     - `src/core/modules.ts`: `ModuleDefinition` (con `order` por defecto) y `ModuleRegistry`. `src/modules/index.ts` descubre los módulos con `import.meta.glob('./*/index.ts', { eager: true })`: nadie edita un archivo común para registrar un módulo.
     - `src/core/content/ContentService.ts`: interfaz `ContentSource`.
     - `src/core/i18n/index.ts`: `t(key, locale)`, que fusiona `core/i18n/{es,en}.json`, `src/ui/i18n.json` y `src/modules/*/i18n.json`.
     - `src/core/seo/types.ts` (`SeoInput`) y `src/core/seo/Seo.astro` mínimo.
     - `src/core/config/site.ts`: datos de la banda tomados de `docs/fuentes.md` §1 (nombre, `alternateName`, redes, URL canónica), sin el correo.
  9. Página provisional `src/pages/index.astro` y `BaseLayout`/`fonts.css` provisionales (A los sustituye en WP1/WP5).
- **Pendiente tras la revisión (2026-12-08)**:
  1. Descubrimiento por `import.meta.glob` en `src/modules/index.ts` y su test.
  2. Esqueletos de `site.ts` (y `astro.config` leyendo `site` de él), `t()` con la fusión de `i18n.json`, `SeoInput` + `Seo.astro`, y `ContentSource`.
  3. Alias en `tsconfig.json`.
  4. Dependencias del punto 2 e integración Preact + prefetch en `astro.config.ts`.
  5. `.env.example` según ADR-0002.
  6. CI en todas las ramas, con e2e + axe y Lighthouse CI; script `lhci`; `lighthouserc.json`.
  7. Proyectos de viewport en `playwright.config.ts`.
  8. README: la URL canónica se cambia en `site.ts`.
- **Dependencias**: ninguna.
- **Aceptación**:
  - `lint`, `check`, `test` y `build` en verde en CI; `git status` limpio.
  - Un módulo de prueba se registra sin tocar archivos comunes.
  - `public/` sirve las mismas rutas que la web actual, incluido el archivo de Google Search Console.
  - QA: smoke (carga y cero cookies).
  - VC: `site.ts` coincide con `docs/fuentes.md` y no lleva el correo.
- **Cubre**: RNF-05 (cabeceras), RNF-11, RNF-12; base de RF-44.

### WP1 · UI y cliente
- **Responsable**: A. **Rama**: `feat/wp1-ui`.
- **Objetivo**: estilos y componentes reutilizables migrados de `main:index.html`, y el JS de cliente compartido.
- **Tareas**:
  1. `src/styles/tokens.css` (variables `:root` actuales), `base.css` y `fonts.css`.
  2. `src/ui/`:
     - marco de foto, retrato 4:5 B/N con color al pasar el ratón, círculos de rayos completos;
     - chips, botones, visor (dialog) de carteles y galería;
     - menú a pantalla completa, que recibe una lista de entradas (anclas en el Hito 1, páginas en el MVP);
     - rayas laterales, pie mínimo, volver arriba, "Desliza" y logo de portada.
  3. `src/ui/form/`: campos accesibles y `FieldFactory` (un campo por tipo Zod), para el panel (WP7) y los formularios públicos (WP8).
  4. `src/ui/i18n.json`: textos de los componentes, solo los de `docs/fuentes.md` §2.10. Los nuevos van a `docs/textos-pendientes.md`.
  5. `src/client/`:
     - un único IntersectionObserver (`.in` / `.above`, raya activa, lazy);
     - menú, visor y volver arriba;
     - "Ver correo" (el correo se compone en el cliente);
     - copiar al portapapeles.
     - Respeta `prefers-reduced-motion`; anima solo `transform` y `opacity`; sin `localStorage`, `sessionStorage` ni cookies.
  6. `src/layouts/BaseLayout.astro` con `<Seo>` (contrato `SeoInput`), skip link y foco visible.
  7. Prueba de concepto de View Transitions compatible con CSP (ADR-0002, R-15). **Resuelto en ADR-0004 §1**: nativas entre documentos (CSS), sin `ClientRouter`.
- **Dependencias**: WP0.
- **Aceptación**:
  - Tests de componentes con el contenedor de Astro (sin páginas de prueba) y unitarios de `client/`.
  - Ningún texto fijo, ningún valor de estilo fuera de `tokens.css`, ningún componente duplicado.
  - QA: axe, teclado en el menú y el visor, reduced-motion, JS de cliente frente al presupuesto de 30 KB gzip.
  - VC: `ui/i18n.json` es idéntico a `docs/fuentes.md` §2.10.
- **Cubre**: RNF-02, RNF-03, RNF-08 (cliente), RNF-13, RNF-15 (piezas); apoyo a RF-04, RF-09, RF-13, RF-20.

### WP2 · i18n, SEO, JSON-LD y Specification de visibilidad
- **Responsable**: B. **Rama**: `feat/wp2-i18n-seo`.
- **Objetivo**: un único sistema de idiomas, head SEO y datos estructurados, y las reglas de dominio compartidas.
- **Tareas**:
  1. `src/core/i18n/`:
     - `t()` real, `es.json` y `en.json` (vacío);
     - `routes.ts` (slugs por idioma; página equivalente o índice si no está traducida);
     - validar que encaja con la configuración `i18n` de Astro que fijó WP0.
  2. Test de aprobación de textos (ADR-0002 §1.3): cruza las claves de los `i18n.json` con `docs/textos-pendientes.md` y `docs/fuentes.md`, y falla con `RELEASE=1` si hay alguna sin aprobar.
  3. `src/core/content/localized.ts` (ya existe desde WP0): regla "sin `en` no hay página en inglés" en el generador de rutas.
  4. `src/core/domain/`: `dates.ts`, `slug.ts`, `concertStatus.ts` (zona Europe/Madrid), `visibility.ts` (habilitado Y con contenido, también por elemento: R-04b). Las capacidades (`capabilities.mail`) las combina cada módulo en su `isVisible()`; `visibility.ts` no importa nada de C.
  5. `src/core/seo/`: `SeoBuilder` e implementación de `Seo.astro`.
  6. `src/core/seo/jsonld/`: factory + builders `WebSite`, `MusicGroup` (`alternateName`, sin correo, `subjectOf` de prensa), `Person`, `MusicEvent`, `NewsArticle`, `BreadcrumbList`. Los builders reciben interfaces de entrada propias; los módulos traducen sus datos a ellas.
  7. Sitemap por idioma e índice, y `robots.txt` generados desde el registro; se retiran `public/sitemap.xml` y `public/robots.txt`.
  8. `ContentService` (fachada) + `SeedSource` sobre `src/core/content/seeds/*.json`.
  9. Semillas de `settings`, miembros, conciertos y salas, prensa y contacto, a partir de `docs/fuentes.md`, con los nombres finales de ADR-0003 §2. Deben cargar con el `db:seed` de WP3.
  10. `src/core/domain/enums.ts` con los valores enumerados (ADR-0003 §3).
- **Dependencias**: WP0.
- **Aceptación**:
  - Unitarios:
    - `concertStatus` (medianoche, cambio de hora);
    - `visibility` (módulo y elemento);
    - `t()`, `routes.ts` y el test de aprobación;
    - cada builder JSON-LD frente a un ejemplo esperado;
    - `SeoBuilder`.
  - El JSON-LD de la portada del Hito 1 equivale al de `main:index.html`.
  - Ningún dato de la banda fuera de `site.ts`; nunca el correo ni "A-49 Sevilla".
  - QA: sitemap y robots válidos; `hreflang` solo entre páginas que existen.
  - VC: cada dato de las semillas tiene entrada en `docs/fuentes.md`.
- **Cubre**: RF-15, RF-40, RF-41 (salvo la imagen OG por concierto), RF-34 (generadores), RNF-04, RNF-13, RNF-14; CU-08, CU-21.

### WP3 · Datos, repositorios, pipeline, adaptadores y EventBus
- **Responsable**: C. **Rama**: `feat/wp3-backend` (nombre real de la rama).
- **Objetivo**: la capa de servidor común.
- **Tareas**:
  1. `src/core/db/`:
     - cliente (Singleton perezoso);
     - `schema/content.ts` (`settings` con `last_publish_at` y `last_change_at`, `members`, `venues`, `concerts`, `galleries`, `gallery_items`, `media` con su ruta en el repo, `posts`, `press`, `epk_assets`);
     - `schema/technical.ts` (`rate_limits`, `altcha_used`);
     - migraciones y `seed.ts` (de las semillas de WP2 a la BD);
     - scripts `db:generate` y `db:migrate`.
  2. Bases Zod con `drizzle-zod` por tabla (`src/core/db/zod.ts`) para que los `schema.ts` de los módulos las refinen. Usa la misma instancia de Zod que `astro/zod`.
  3. `src/core/repo/BaseRepository.ts` (Template Method; publicado/borrador; filtros) y `DbSource.ts` (implementa `ContentSource`).
  4. `src/core/http/pipeline.ts` (Chain of Responsibility) + pasos `rateLimit` (IP con hash y sal diaria), `altcha` y `validate`. `auth`, `rbac`, `csrf` y `audit` quedan como interfaz para WP4.
  5. `src/core/capabilities.ts`: `capabilities.mail` calculado del entorno (hoy `false`) (ADR-0002 §1.1).
  6. `src/core/adapters/`:
     - `mail/`: interfaz, `NullMailAdapter` y adaptador de prueba en memoria;
     - `storage/`: interfaz, `GitHubRepoStorage` y adaptador local para tests. `GitHubRepoStorage` escribe solo en las rutas permitidas, con lista blanca de extensiones, comprobación del tipo real y nombre con id único;
     - `captcha/`: ALTCHA con anti-replay;
     - `embeds/`: solo interfaz (latente).
  7. `src/core/media/variants.ts`: configuración de anchos y formatos para `<Picture>` (la usan A y B). Sin `sharp` en tiempo de ejecución.
  8. `src/core/events/bus.ts` + `types.ts` (`content.saved`, `content.deleted`, `news.published`, `publish.requested`) y suscriptor `DeployHook` con el límite de una publicación cada 60 s (`settings.last_publish_at`).
  9. Regla `ignoreCommand` en `vercel.json` para los commits `media:` (ADR-0002 §1.2), validada en una vista previa.
  10. `src/middleware.ts` con el interruptor `BACKEND_ENABLED`: 404 en `/api/*` y `/admin/*` si vale `false`.
  11. `src/pages/api/altcha/challenge.ts`. Variables nuevas en `.env.example`.
- **Dependencias**: WP0.
- **Aceptación**:
  - Unitarios:
    - pipeline (orden, cortocircuito, errores genéricos), rate limit y ALTCHA (válido, caducado, repetido);
    - `BaseRepository` contra Postgres de test;
    - `GitHubRepoStorage` con la API simulada (rutas prohibidas y extensiones rechazadas);
    - límite de publicación, EventBus, `capabilities` y `NullMailAdapter`.
  - La web pública se construye sin acceso a la BD (RNF-10).
  - Ningún módulo importa un proveedor concreto.
  - QA: `/api/altcha/challenge` sin cookies; 429 por rate limit; con `BACKEND_ENABLED=false`, `/api/*` y `/admin/*` dan 404.
  - VC: `seed.ts` no altera los datos de las semillas.
- **Cubre**: RF-34 (EventBus, publicación), RF-35 (almacenamiento y variantes), RNF-05 (Zod, rate limit), RNF-09, RNF-10; base de RF-12, RF-13, RF-23.

### WP4 · Cuentas y seguridad
- **Responsable**: C. **Rama**: `feat/wp4-cuentas`.
- **Objetivo**: cuentas del panel sin depender del correo (ADR-0002 §1.1), API del panel y pantallas mínimas de acceso.
- **Tareas**:
  1. `src/core/db/schema/accounts.ts` + migración:
     - `users` con el estado de verificación `provisional` \| `verified`;
     - `invitations`, `sessions` con `state` (`pending_2fa` \| `active`), `known_devices`, `recovery_codes`, `password_resets` y `audit_log`.
  2. `src/core/auth/`:
     - `passwords.ts`: argon2id, mínimo 12 caracteres, k-anonimato;
     - `totp.ts` y `crypto.ts`: AES-GCM;
     - `sessions.ts`: `__Host-a49_session` HttpOnly Secure SameSite=Strict, `pending_2fa` 10 min, 12 h de inactividad / 7 días como máximo, revocables;
     - `invitations.ts`: enlace de un solo uso de 48 h que se entrega en mano; abrirlo deja la verificación `provisional`;
     - `recovery.ts`: 10 códigos, y restablecimiento asistido por un admin (enlace de 30 min que, al usarse, cierra todas las sesiones);
     - bloqueo progresivo;
     - detección de dispositivo nuevo (90 días).
  3. Pasos de pipeline:
     - `auth`;
     - `rbac` (Proxy, matriz de ADR-0002 §2.2);
     - `csrf`: `Origin` + `Sec-Fetch-Site` + token sincronizador en la sesión, enviado en `X-CSRF-Token`;
     - `audit`.
  4. Avisos de dispositivo nuevo y de cambio de contraseña como eventos hacia `MailAdapter` (hoy nulo), registrados en la auditoría.
  5. API de cuentas:
     - `/api/auth/login`, `/api/auth/2fa`, `/api/auth/logout`;
     - `/api/auth/password/reset` (consume el enlace asistido);
     - `/api/auth/invite/accept`;
     - `/api/account/sessions[/id]`, `DELETE /api/account`.
     - Sin "olvidé mi contraseña" pública mientras `capabilities.mail` sea `false`.
  6. API del panel:
     - `/api/admin/[module]` y `/api/admin/[module]/[id]` (genéricos sobre el registro);
     - `/api/admin/media` (recibe la imagen ya reducida en el navegador y la sube con `StorageAdapter`);
     - `/api/admin/publish` ("Publicar ahora");
     - `/api/admin/users` (invitar y devolver el enlace, rol, borrar, restablecimiento asistido);
     - `/api/admin/audit`.
  7. `scripts/admin-bootstrap.ts` + `npm run admin:bootstrap`: crea la invitación de la primera cuenta admin e imprime el enlace.
  8. Pantallas mínimas en `src/pages/admin/`: login, 2FA, aceptar invitación (QR y códigos) y restablecer, con componentes de `ui/`. Sus textos van a `docs/textos-pendientes.md` §WP4.
  9. Ampliar `src/middleware.ts` (WP3): carga la sesión en `/admin`, `/api/admin` y `/api/account`.
- **Dependencias**: WP1 (formularios), WP3.
- **Aceptación**:
  - Unitarios:
    - contraseña (hash y política), TOTP y cifrado;
    - invitación de un solo uso con caducidad, reset asistido, códigos de recuperación;
    - bloqueo progresivo, `pending_2fa` (no sirve fuera de `/2fa` y caduca);
    - rotación de sesión, dispositivo nuevo, `rbac` según la matriz, `csrf` (sin `Origin`, `Origin` ajeno, token ausente o erróneo).
  - Errores genéricos. Ningún secreto en el repo.
  - QA:
    - e2e de CU-12 (bootstrap + invitación), CU-13 (con restablecimiento asistido) y CU-19 por API;
    - fuerza bruta;
    - tokens caducados y reutilizados;
    - atributos exactos de la cookie;
    - ningún `Set-Cookie` fuera de `/admin` y `/api`.
  - VC: textos de las pantallas registrados y aprobados antes del Hito 2.
- **Cubre**: RF-30 (API), RF-31, RF-35 (endpoint), RF-37, RF-44 (API), RNF-05 (CSRF), RNF-06 (con avisos pospuestos), RNF-08 (cookie del panel); CU-12, CU-13, CU-18 (API), CU-19.

### WP5 · Portada de una página idéntica a la actual (Hito 1)
- **Responsable**: A. **Rama**: `feat/wp5-paridad`.
- **Objetivo**: la web actual de una página reconstruida sobre la nueva arquitectura, idéntica en textos, imágenes, orden, comportamiento y datos estructurados (ADR-0002 §1.4).
- **Tareas**:
  1. `src/pages/[...lang]/index.astro`:
     - portada: logo completo y grande + "Desliza", fundido de entrada, zoom y desvanecido al hacer scroll, altura máxima 950 px y todo visible sin animar por encima de 2000 px de alto;
     - después, las secciones de portada de los módulos visibles en su orden (Composite): La banda, Seis formas, Sonido, Del ensayo al escenario (con El primer paso), Conciertos, Contacto, Cierre.
     - Borra `src/pages/index.astro` provisional.
     - Al empezar, si WP2 ya está en `develop`: `uiText()` usa `t(key, locale, params)` y se borra `fill()` (ADR-0004).
  2. Vistas de las secciones de portada en `src/modules/{members,concerts,press,contact}/components/` (`HomeSection*.astro`), con props de vista propias (no dependen de `schema.ts`) **[JP]**.
  3. Rayas laterales actuales + menú a pantalla completa con las secciones como anclas, pie mínimo, volver arriba, visor de carteles, "Ver correo" y la línea del próximo concierto en el cierre.
  4. `src/pages/[...lang]/[...path].astro`: página única que resuelve las rutas de los módulos. En el Hito 1 no genera ninguna (WP13 las activa).
  5. `src/pages/404.astro`, con sus textos en `docs/textos-pendientes.md` §WP5.
- **Dependencias**: WP1, WP2. WP6 en paralelo, unidos por el contrato de vistas.
- **Aceptación**:
  - Capturas a 1440, 1024, 768 y 375 px frente a `main`, aprobadas por el JP: sin diferencias visibles salvo el menú nuevo.
  - QA:
    - axe y teclado;
    - 1024×6000 sin contenido oculto;
    - cero cookies y ningún `Set-Cookie`;
    - el HTML no contiene el correo;
    - Lighthouse ≥ 95 y JS < 30 KB gzip;
    - ningún bloque vacío (Próximos conciertos se oculta sin conciertos futuros);
    - `/api/*` y `/admin/*` dan 404 en el build del Hito 1;
    - el `<script type="application/ld+json">` de `dist/index.html` equivale a `src/core/seo/jsonld/__fixtures__/main-d8abd88.jsonld.json`, salvo las diferencias que apruebe el VC (por ejemplo, `startDate` sin la hora de puertas). Además, la prueba de resultados enriquecidos de la vista previa da cero errores antes del Hito 1.
  - La portada pinta el JSON-LD con `<Seo>` a partir de los nodos de `homeJsonLd()` (o de los `jsonld.ts` de los módulos tras WP6), sin escribirlo a mano.
  - VC: textos idénticos a `docs/fuentes.md` §2; títulos sin números; nada de formato diapositiva.
- **Cubre**: RF-01 (portada), RF-13 (parte estática), RF-43, RNF-01, RNF-02, RNF-03, RNF-04 (viewport alto), RNF-15; CU-01 (vista).

### WP6 · Conciertos (con ICS), miembros, prensa y contacto: datos y secciones
- **Responsable**: B. **Rama**: `feat/wp6-conciertos-miembros-prensa`.
- **Objetivo**: los módulos de la fase 0 con datos, visibilidad, sección de portada, JSON-LD e ICS. Las páginas propias llegan en WP13.
- **Tareas**:
  1. `src/modules/concerts/`:
     - `schema.ts` (refina la base de `drizzle-zod`), `repository.ts`, `jsonld.ts` (MusicEvent con `offers` solo si es futuro);
     - `homeSection` (Próximos / Anteriores) y el bloque del cierre;
     - `admin.ts`, `events.ts`, `i18n.json`, `index.ts`.
  2. ICS: `src/pages/conciertos/[slug].ics.ts` y `src/pages/conciertos.ics.ts`. Fuera del sitemap y sin enlace hasta WP13.
  3. `src/modules/members/`: lo mismo, con la bio de la banda y los retratos. `isVisible` por miembro: sin bio individual no hay ficha (R-04b).
  4. `src/modules/press/`: Bolosur; alimenta "El primer paso" y el `subjectOf` del JSON-LD.
  5. `src/modules/contact/`: datos (redes, Linktree) e `index.ts`; la sección la pinta A en WP5.
  6. Unificar el modelo según ADR-0003 §4:
     - borrar `src/core/content/schemas.ts`;
     - un `schema.ts` por módulo refinando la base de `drizzle-zod`;
     - `sections.ts` y `media.ts` en `src/core/content/`;
     - `ContentService` solo con `list` y `get`;
     - repartir `src/core/seo/home.ts` entre los `jsonld.ts` de los módulos;
     - un test de que cada semilla valida con la base `insert` de su tabla.
- **Dependencias**: WP2, WP3.
- **Aceptación**:
  - Unitarios: próximo / anterior, ICS (RFC 5545, zona horaria), `isVisible` de módulo y elemento, JSON-LD.
  - Un concierto pasado pierde Entradas y `offers`.
  - QA: e2e de CU-01 y CU-02 (el ICS se descarga y es válido); resultados enriquecidos de MusicEvent; módulo vacío ausente.
  - VC: fechas, salas, ciudades, enlaces, miembros, instrumentos y prensa con fuente; dudas de `docs/fuentes.md` §8 respetadas (nada decidido por cuenta propia).
- **Cubre**: RF-02 (datos), RF-03, RF-05, RF-11 (datos), RF-40 (MusicGroup, Person, MusicEvent), RNF-04; CU-01, CU-02, CU-21.

### Hito 1 · Paridad en producción (solo estática)
- QA: batería de WP5 sobre `develop`, resultados enriquecidos y 404 del backend.
- VC: informe completo.
- JP: revisión de arquitectura y duplicación.
- Usuario: revisa la vista previa y aprueba.
- En producción: `BACKEND_ENABLED=false` y sin variables del backend.

### WP7 · Panel genérico y media
- **Responsable**: A. **Rama**: `feat/wp7-panel`.
- **Objetivo**: interfaz del panel que funciona para cualquier módulo registrado.
- **Tareas**:
  1. `src/pages/admin/index.astro` y `src/pages/admin/[module]/[...id].astro`: listado y formulario genéricos (islas Preact) desde el `schema.ts` del módulo con `FieldFactory`, contra la API de WP4.
  2. `src/admin/`:
     - media: reducción de la imagen en el navegador (canvas, por debajo de ~4 MB) antes de subirla; alt `{es, en}`, crédito; aviso si un PDF pasa de ~4,5 MB;
     - módulos (activar, desactivar, ordenar), usuarios (invitar mostrando el enlace para entregar en mano, rol, borrar, restablecimiento asistido), auditoría;
     - mis sesiones, borrar mi cuenta;
     - indicador "cambios sin publicar" + botón "Publicar ahora".
     - Lo de solo admin se oculta a los editores según ADR-0002 §2.2.
  3. Acciones que declare un módulo en `admin.ts` (exportar suscriptores, enviar aviso), como punto de extensión genérico.
  4. Ajuste visual de las pantallas de acceso de WP4.
  5. Textos del panel en `docs/textos-pendientes.md` §WP7.
- **Dependencias**: WP4, WP5.
- **Aceptación**:
  - Un campo nuevo en un `schema.ts` aparece en el formulario sin tocar el panel (test).
  - Una imagen de 10 MB se sube reducida.
  - QA: e2e de CU-14, CU-15, CU-17, CU-18 y CU-19 (UI); axe y teclado; un editor no ve usuarios, módulos, auditoría ni suscriptores.
  - VC: textos registrados y aprobados antes del Hito 2.
- **Cubre**: RF-30, RF-31 (UI), RF-35 (UI y reducción), RF-37 (UI), RF-44 (UI); CU-14, CU-15, CU-17, CU-18, CU-19.

### WP8 · Contacto, contratación, newsletter, cron y purgas
- **Responsable**: C. **Rama**: `feat/wp8-formularios-newsletter`.
- **Objetivo**: los formularios públicos (ocultos mientras `capabilities.mail` sea `false`) y los procesos automáticos de datos personales.
- **Tareas**:
  1. Contacto:
     - `src/modules/contact/schema.ts` y `components/ContactForm.astro` (con `FieldFactory`, ALTCHA y honeypot);
     - `src/pages/api/contact.ts`: correo a la banda con `reply-to`, sin guardar nada; alternativa si falla ("Ver correo", Linktree).
     - El formulario solo es visible con `capabilities.mail`.
  2. `src/modules/booking/`: esquema, formulario y `src/pages/api/booking.ts` (correo a la banda + acuse). Módulo visible solo con `capabilities.mail`.
  3. `src/modules/newsletter/`:
     - tablas: `src/core/db/schema/subscribers.ts` (`subscribers`, `suppression_list`) + migración;
     - API: `src/pages/api/newsletter/{index,confirm,unsubscribe}.ts`;
     - flujo: `pending` con consentimiento y versión del texto; misma respuesta ante duplicados;
     - confirmación: página `/newsletter/confirmar` con un botón que hace POST;
     - baja: POST en un clic (RFC 8058), y el GET muestra una página con botón;
     - panel: `src/pages/api/admin/newsletter/send.ts` (solo admin), exportación y borrado a petición;
     - suscriptor de `news.published` (CU-16).
  4. `src/core/privacy/retention.ts`: Strategy de purga por tipo de dato con todos los plazos de ADR-0002 §2.1, incluida la seudonimización de la auditoría de usuarios borrados.
  5. `src/pages/api/cron/daily.ts` (con secreto): reconstrucción diaria y purgas. Cron diario en `vercel.json`.
  6. Textos de formularios, consentimiento y correos en `docs/textos-pendientes.md` §WP8.
- **Dependencias**: WP3, WP4. WP7 en paralelo, por el punto de extensión de `admin.ts`.
- **Aceptación**:
  - Unitarios: esquemas, cada estrategia de purga en su límite, estados del suscriptor, lista de supresión, cabeceras List-Unsubscribe.
  - Los mensajes no se guardan en ninguna tabla (test).
  - Con `mail = false`, ni formularios ni newsletter aparecen en menú, páginas, sitemap ni JSON-LD.
  - QA: e2e de CU-06, CU-07, CU-11 y CU-20 con `mail = true` en el entorno de prueba (adaptador en memoria y ALTCHA real); sin cookies; ALTCHA repetido rechazado; alternativa ante fallo.
  - VC: textos registrados; el consentimiento lleva versión.
- **Cubre**: RF-12, RF-13 (formulario), RF-23, RF-32, RF-33, RNF-07 (consentimiento, plazos), RNF-08 (antispam), RNF-10 (alternativa); CU-06, CU-07, CU-11, CU-16 (envío), CU-20.

### WP13 · Reparto en páginas (MVP)
- **Responsable**: B. **Rama**: `feat/wp13-paginas`. Va en la oleada 3, antes de WP9 **[JP]**.
- **Estado (2026-12-09)**: implementado en `feat/wp13-paginas`. Pendiente: aprobar los 5 textos de `docs/textos-pendientes.md` §WP13 e integrar en `develop`. Notas:
  - la sala y el cartel de cada concierto en `/conciertos` enlazan a su ficha; el cartel solo se amplía en la ficha (cambio del 2026-12-09);
  - "El primer paso" pasó de la ficha de Malandar al final de `/banda` (ADR-0002 §5, cambio del 2026-12-09);
  - sin mapa en la ficha: ninguna sala tiene dirección (ADR-0002 §5); se añadirá cuando la haya;
  - sin fichas `/banda/<miembro>/`: ningún miembro tiene bio (R-04b);
  - el pie lista las páginas y es la navegación sin JS (ADR-0004 §3); sin JS, el botón ☰ es un enlace a esa navegación del pie (petición del usuario, 2026-12-09).
- **Requisito previo**: el usuario aprueba el mapa de ADR-0002 §3, incluida la opción para "El primer paso".
- **Objetivo**: pasar de la portada de una página a las páginas por módulo sin cambiar ningún texto.
- **Tareas**:
  1. `routes.ts` de members (`/banda`; las fichas `/banda/[miembro]` solo si hay bio), concerts (`/conciertos`, `/conciertos/[slug]`), press (`/prensa`) y contact (`/contacto`).
  2. Vistas de página en los `components/` de esos módulos (`Page*.astro`, `Detail*.astro`), compuestas con `ui/`. Si hace falta un componente nuevo de `ui/`, se pide a A por el orquestador.
  3. Ficha de concierto según R-19: cartel, fecha, hora de puertas, sala y ciudad (con mapa si hay dirección), bandas del cartel y Entradas si es futuro; setlist, crónica y galería solo si existen; sin precios. Enlace al ICS del concierto y al feed.
  4. La portada se queda en el logo, el cierre con el próximo concierto y la última noticia (cuando exista). El menú pasa a listar páginas; rayas laterales por página.
  5. BreadcrumbList, sitemap e `hreflang` de las páginas nuevas.
  6. Navegación sin JS entre las páginas (ADR-0004 §3). Si hay que cambiar el menú o el pie de `ui/`, se le pide a A.
- **Dependencias**: WP5, WP6.
- **Aceptación**:
  - QA: e2e de CU-01 (portada → conciertos → ficha → Entradas) y CU-02 (desde la ficha); axe; capturas; 1024×6000 en cada página; módulos sin contenido ausentes; con JS desactivado se llega a todas las páginas visibles.
  - VC: cada texto está en la página que marca el mapa aprobado, idéntico, sin duplicar fuera de lo aprobado.
- **Cubre**: RF-01 (portada del MVP), RF-02, RF-04, RF-11, RF-40 (BreadcrumbList); CU-01, CU-02.

### WP9 · EPK, galerías y noticias
- **Responsable**: B. **Rama**: `feat/wp9-epk-galeria-noticias`.
- **Objetivo**: los módulos restantes del MVP, completos y con sus vistas.
- **Tareas**:
  1. `src/modules/epk/`:
     - `/epk` con bio corta y larga y botón copiar; cifras y vídeo solo si existen (`EmbedFacade` latente);
     - kit de prensa: fotos, logo y dossier PDF sueltos, más el ZIP generado en el build (`src/pages/epk/kit.zip.ts` o equivalente);
     - rider, stage plot y hospitality con versión y fecha, solo los aprobados. Archivos en `public/media/docs/`.
  2. `src/modules/gallery/`: `/galeria` y `/galeria/[slug]`, con `<Picture>` sobre `src/assets/media/`, el visor de `ui/`, crédito y alt; enlace desde la ficha de concierto.
  3. `src/modules/news/`: `/noticias` y `/noticias/[slug]` (NewsArticle), RSS por idioma, sección "última noticia" en portada; emite `news.published`.
  4. Portada (petición del usuario, 2026-12-09): tres bloques con contenido que ya existe, cada uno con enlace a su página:
     - presentación breve de la banda → `/banda`;
     - concierto destacado: el próximo con Entradas o, si no hay, el último con su cartel → su ficha;
     - la cita de Bolosur → `/prensa`.
     Rótulos y botones nuevos, a aprobar (`docs/textos-pendientes.md` §WP9). Imágenes con carga diferida, sin empeorar el LCP de la portada.
- **Dependencias**: WP2, WP3, WP13 (ficha de concierto), WP1 (visor).
- **Aceptación**:
  - Unitarios: visibilidad de módulo y recurso, RSS válido, NewsArticle, versión y fecha de los riders, contenido del ZIP.
  - QA: e2e de CU-04, CU-05, CU-09 y CU-10; descargas con nombre y tipo correctos; módulos vacíos ausentes (hoy no hay noticias, galerías ni riders aprobados).
  - VC: bios con fuente o aprobadas; créditos; solo documentos aprobados; el correo no aparece en el PDF publicado, salvo que el usuario lo acepte (`docs/fuentes.md` §8, duda 19).
- **Cubre**: RF-01 (última noticia), RF-09, RF-10, RF-20, RF-21, RF-22, RF-40 (NewsArticle); CU-04, CU-05, CU-09, CU-10, CU-15 (vista), CU-16 (publicación), CU-17 (vista).
- **Estado (2026-12-09)**: implementado en `feat/wp9-epk-galeria-noticias`, textos aprobados e integrado en `develop`. Notas:
  - Fechas visibles en español: DD-MM-AAAA en toda la web (`formatDate`, decisión del usuario 2026-12-09); el bloque de documentos del EPK se llama "Rider técnico".
  - Rider técnico publicado en `/epk` (USR 2026-12-09, `docs/fuentes.md` §6.1): el PDF del usuario, que ya incluye el plano de escenario, en una copia sin la línea del correo y sin versión ni fecha. Con él, `/epk` aparece en el menú, el pie, el sitemap y Lighthouse. Sin bios ni kit, el título "EPK" va en el bloque del rider.
  - Portada: los bloques salen del registro (`homeSection.load`, carga perezosa como las páginas) entre el logo y el cierre; "Desliza" baja al primero. Hoy: banda, último concierto (Fun Club) y cita de Bolosur.
  - Noticias, galerías y EPK están hechos pero **ocultos** porque no hay contenido: sin rutas, menú, pie, sitemap, RSS ni ZIP. Aparecen solos al publicar contenido (`seeds/posts.json`, `galleries.json` + `gallery_items.json`, `epk_assets.json` o, más adelante, el panel).
  - Feeds: `FeedDefinition.render` + ruta genérica `src/pages/[...feed].ts` (el RSS solo existe si el módulo es visible). El `.ics` sigue con su página propia.
  - Noticias: fecha de publicación futura = programada (sale en la reconstrucción diaria de ese día). Al pasar a publicada se emite `news.published` una sola vez.
  - Visor: las fotos de una galería se recorren con Anterior/Siguiente y las flechas del teclado; los carteles siguen igual.
  - EPK: las bios son las secciones `bio-corta` y `bio-larga` (duda 1 de `docs/fuentes.md` §8); kit = dossier, fotos y logo, con ZIP sin compresión generado en el build (`src/core/files/zip.ts`, sin dependencias); bloque "Rider técnico" (rider, stage plot y hospitality) con versión, fecha, formato y tamaño. Nada se publica sin aprobación (dudas 15-21).

### WP10 · Inglés y OG
- **Responsable**: B. **Rama**: `feat/wp10-ingles-og`.
- **Objetivo**: páginas `/en/…` solo donde la banda haya escrito el inglés (contenido e interfaz, R-21), e imagen OG por concierto.
- **Tareas**:
  1. Generación de `/en/…` con slugs traducidos y selector de idioma (misma página o índice).
  2. Cargar en `en.json` y en los `i18n.json` los textos de la banda.
  3. Sitemap EN, `hreflang` recíproco, RSS EN.
  4. `src/core/seo/og-image.ts`: imagen OG por concierto en el build.
- **Dependencias**: WP2, WP9, WP13.
- **Aceptación**:
  - Sin textos en inglés no existe ninguna ruta `/en/` (test).
  - QA: e2e de CU-08; `hreflang`; OG por concierto.
  - VC: todo el inglés procede de la banda.
- **Cubre**: RF-15 (EN), RF-41 (OG por concierto), RNF-13; CU-08, CU-21.
- **Estado (2026-12-09)**: hecho lo que no depende de los textos de la banda; integrado en `develop`. Notas:
  - Slugs en inglés en todas las rutas (`band`, `concerts`, `news`, `gallery`, `press`, `epk`, `contact`; RSS en `/en/news/rss.xml`). Son una propuesta técnica y se pueden cambiar sin coste mientras no haya páginas en inglés. No generan nada: una ruta solo existe en inglés si declara `content` y ese contenido está escrito en inglés (`src/core/i18n/routes.ts`).
  - El selector de idioma, `hreflang` recíproco y sitemap por idioma ya existían (WP2/WP13) y siguen ocultos sin inglés.
  - Imagen OG por concierto: `src/core/seo/og-image.ts` (sharp, 1200×630 JPEG: cartel con marco rojo + logo, sin texto) servida en `/og/conciertos/<slug>.jpg` y usada como `og:image` de la ficha.
  - **Pendiente para cuando la banda escriba el inglés** (WP10b): cargar los textos en `en.json` y los `i18n.json`, declarar `content` en cada ruta con lo que necesita en inglés, y repasar la visibilidad por idioma de prensa (hoy `press.isVisible` no mira el idioma). Probar CU-08 completo.

### WP11 · Legal y endurecimiento de la CSP
- **Responsable**: C. **Rama**: `feat/wp11-legal-csp`.
- **Tareas**:
  1. `src/modules/legal/`: `/aviso-legal`, `/privacidad` y `/cookies`. Claude redacta los textos en `docs/textos-pendientes.md` §WP11 con los datos del titular, y el usuario los aprueba. Enlaces en el pie.
  2. CSP según ADR-0004 §2:
     - `script-src` con hashes de `security.csp`, sin `unsafe-inline`;
     - `style-src-elem 'self'` + hashes;
     - `style-src-attr 'unsafe-inline'`;
     - `form-action` limitado a los formularios propios;
     - HSTS.
  3. C aporta la lista técnica de tratamientos, plazos y proveedores (Neon, Vercel, GitHub; Resend cuando haya dominio). El JP redacta en `docs/` el registro de actividades de tratamiento y el procedimiento de brechas.
- **Dependencias**: WP7, WP8, WP9.
- **Aceptación**:
  - QA: ninguna violación de CSP en la web pública ni en el panel; cabeceras; formularios funcionando; sin regresión de Lighthouse.
  - VC: datos del titular tal como los da el usuario; la política de cookies declara solo `__Host-a49_session`; textos aprobados.
- **Cubre**: RF-42, RNF-05 (CSP, HSTS), RNF-07 (información y registro), RNF-08 (declaración).
- **Decisión del usuario (2026-12-09)**: no se publican datos personales de ningún miembro como titular. La tarea 1 (páginas legales) y la 3 quedan **aplazadas** hasta que la banda se constituya como asociación; entonces se usan los datos de la asociación. Mientras tanto, la web pública sigue sin formularios, newsletter ni contratación (recogerían datos sin responsable identificado), sin cookies y con el correo solo tras "Ver correo". En WP11 se hace ahora solo la tarea 2 (CSP y HSTS).
- **Estado (2026-12-09)**: tarea 2 hecha e integrada en `develop`:
  - `security.csp` de Astro: cada página lleva un `<meta>` con los hashes de sus scripts y estilos. `script-src` sin `'unsafe-inline'`; `style-src-elem 'self'` + hashes; `style-src-attr 'unsafe-inline'`; además `default-src`, `img-src`, `font-src`, `connect-src 'self'`, `object-src 'none'`, `base-uri 'self'` y `form-action 'self'` (los formularios envían por `fetch` a la propia web).
  - `vercel.json`: HSTS (`max-age=63072000; includeSubDomains`) y `frame-ancestors 'none'`, que no vale en un `<meta>`. Su CSP mantiene `'unsafe-inline'` para no bloquear los hashes del `<meta>`; el navegador exige las dos políticas, así que manda la estricta.
  - `scripts/preview.mjs` aplica las cabeceras de `vercel.json`, y `tests/e2e/wp11-csp.spec.ts` comprueba cabeceras, hashes, cero violaciones al navegar e interactuar, y que un script inyectado se bloquea.
  - Sin comprobar en e2e: el panel (`/admin`), porque el backend está apagado; Astro le pone el mismo `<meta>`. Revisarlo al encender el backend.

### WP12 · Pulido de fluidez
- **Responsable**: A. **Rama**: `feat/wp12-fluidez`.
- **Tareas**: medir y ajustar View Transitions, prefetch, LCP, CLS, INP y JS por página. Solo toca `src/ui/`, `src/client/`, `src/styles/` y `src/layouts/`.
- **Dependencias**: WP13, WP9.
- **Aceptación**: QA: umbrales de RNF-01 y Lighthouse ≥ 95 en todas las páginas, sin regresión de paridad ni de a11y.
- **Cubre**: RNF-01, RNF-02.
- **Estado (2026-12-09)**: integrado en `develop`. Medición con Lighthouse (móvil simulado, mediana de 3): todas las páginas entre 0,98 y 1,00 de rendimiento; LCP de 1,5 a 2,1 s, CLS ≤ 0,007, TBT ≤ 121 ms (varía entre ejecuciones) y JS de 11 a 15 KB por página. Ya cumplía los umbrales; ajustes:
  - `/banda/`: la primera foto, que es el LCP en escritorio, se cargaba en diferido; ahora con prioridad (`eager` + `fetchpriority="high"`). En la portada sigue en diferido, porque allí va bajo el logo.
  - View Transitions: el botón del menú tiene `view-transition-name` y se queda quieto al cambiar de página en vez de fundirse.
  - Revisado sin cambios: prefetch al pasar por encima (en móvil no hay hover; las alternativas precargan de más), CSS en línea (evita bloqueo en 4G) e imágenes con `srcset` ajustado.
  - El LCP móvil de `/banda/` y de la ficha de concierto ronda 2,1 s en la simulación (el texto espera al revelado y el cartel pesa ~90 KB); en un navegador real de escritorio es de unos 0,4 s.

### Hito 2 · MVP
- QA:
  - todos los CU del MVP (los que necesitan correo, con el adaptador de prueba);
  - axe, Lighthouse CI, 1024×6000, cero cookies, correo ausente, módulos vacíos ocultos;
  - seguridad de cuentas;
  - capturas.
- VC: informe completo y todos los textos nuevos aprobados (el test de aprobación con `RELEASE=1` pasa).
- JP: revisión final. Usuario: aprobación. En producción se activan `BACKEND_ENABLED` y las variables del backend.
- **Estado (2026-12-09)**: hecho. `develop` integrado en `main` (d8e01a7) con aprobación del usuario y comprobado en producción: páginas, `.ics`, sitemap, OG, rider, AVIF, 404, `/api` y `/admin` en 404, cron con 401 sin clave (`CRON_SECRET` configurado), CSP y HSTS, sin correo en el HTML y sin errores en consola. Antes del paso: título "Electronic Press Kit" en `/epk` y foto de `/contacto/` en AVIF y con prioridad (el LCP móvil llegaba a 3,6 s en la CI).
- **Ajuste (USR 2026-12-09)**: el backend sigue apagado en producción (sin titular legal; ver WP11). Para que los conciertos pasen solos a "anteriores", el cron diario de `vercel.json` (`/api/cron/daily`) responde aunque el backend esté apagado y entonces solo relanza la publicación con el deploy hook, sin base de datos (`ALWAYS_ON_PATHS` en `src/core/http/backendGate.ts`). En Vercel (Production) hacen falta:
  - `CRON_SECRET`: valor aleatorio; Vercel lo envía como `Authorization: Bearer …` al llamar al cron.
  - `VERCEL_DEPLOY_HOOK_URL`: deploy hook de la rama `main` (Settings → Git → Deploy Hooks).
  - Sin ellas, el cron responde 503 o no hace nada: la web funciona igual, pero sin recompilación diaria.
- **Corrección (2026-12-10): origen del contenido del build.** Hasta ahora la web leía siempre las semillas (`SeedSource`) y nunca la base de datos, así que con el backend encendido lo guardado en el panel no habría llegado a la web. Ahora `src/core/content/source.ts` elige el origen:
  - backend apagado: las semillas (como hasta hoy; el build no necesita base de datos);
  - `BACKEND_ENABLED=true`: la base de datos (`DbSource`, una lectura por colección y build). Sin `DATABASE_URL`, o si la base de datos falla, el build falla y no publica las semillas.
  - Las dos formas dan lo mismo a las páginas (`toContentRecord`: un `null` es "sin valor"; `parity.test.ts`).
  - De paso: `db:seed` perdía la variante `avif` de las fotos (`media.variants`); ya no.
  - **Pendiente al encender el backend**: `npm run db:migrate` y `npm run db:seed` antes del primer build con `BACKEND_ENABLED=true`, y comprobar en una vista previa que guardar en el panel y publicar cambia la web.
- **Ajuste (2026-12-10): panel sin formularios.** Nuevo interruptor `PUBLIC_FORMS_ENABLED`, independiente de `BACKEND_ENABLED`: sin él, `/api/contact`, `/api/booking`, `/api/newsletter*` y `/api/altcha/*` dan 404 (`publicFormsGate` en `src/core/http/backendGate.ts`, con la misma normalización anti-bypass) y los formularios y las páginas de la newsletter no se pintan (`publicFormsEnabled()` en `src/core/capabilities.ts`). `/admin/*`, `/api/auth/*`, `/api/account/*` y `/api/admin/*` siguen con `BACKEND_ENABLED`. Así se enciende solo el panel, sin parte legal (su única cookie es la de sesión).
  - Sin correo, el panel no se rompe: invitación y restablecimiento dan un enlace en pantalla; los avisos de seguridad no se envían (quedan en `audit_log`). La primera cuenta se crea con `npm run admin:bootstrap`.
  - En Vercel (Preview primero, luego Production): `BACKEND_ENABLED=true`, `DATABASE_URL`, `TOTP_ENCRYPTION_KEY`, `IP_HASH_SECRET`, `CRON_SECRET`, `VERCEL_DEPLOY_HOOK_URL`, `GITHUB_TOKEN`, `GITHUB_REPO`, `GITHUB_BRANCH`. Sin `PUBLIC_FORMS_ENABLED`, `ALTCHA_HMAC_KEY` ni las de correo.
  - Pasos: `npm run db:migrate`, `npm run db:seed`, `npm run admin:bootstrap`, desplegar y comprobar en una vista previa que guardar en el panel y publicar cambia la web (README, «Encender solo el panel»).

- **Ajuste (2026-12-11): archivos e imágenes desde el panel.** Petición del usuario: poder hacer CRUD de todo lo que tenga fotos o documentos. En producción desde el 2026-12-11 (`main` 1f01208), probado por el usuario y con sus textos aprobados.
  - Biblioteca (`/admin/media`): miniaturas, filtro por tipo, "Se usa en…", sustituir conservando el id (un solo commit `media:`) y borrado bloqueado (409) si se usa.
  - Selector de archivos en los formularios; fotos de las galerías (añadir, ordenar, pie, quitar); textos de las páginas en `/admin/bloques` (título, párrafos y foto; sin crear ni borrar bloques).
  - Logo e imagen para compartir como elementos `logo` e `imagen-compartir` de la biblioteca; de ellos salen el logo de la portada, `/og/logo.jpg`, `/og/web.jpg` y el OG de cada concierto.
  - Subidas por trozos (R-23). Migración 0006 aplicada en producción el 2026-12-11.
  - Lo subido como documento se puede descargar en `/media/docs/…` y queda en el repositorio aunque no se enlace; el usuario prefirió no avisarlo en el panel.
  - No volver a ejecutar `db:seed` en producción: sobrescribiría lo cambiado desde el panel.

### Auditoría independiente (2026-12-12)
Dos auditores (web publicada y código). Web: Lighthouse 100 en todo, sin enlaces rotos ni errores de axe. Arreglados en `fix/auditoria-panel`: A1 y A2. Lo demás, pendiente por orden:
- **A1 (hecho)** Sustituir un archivo borraba el anterior antes de validar y de actualizar la base de datos: un fallo dejaba la fila apuntando a un archivo borrado y el build fallaba. Ahora: validar, subir el nuevo, actualizar la fila y borrar el anterior (dos commits `media:`, así que dos despliegues por sustitución).
- **A2 (hecho)** Un editor podía cambiar `path`, `content_type` y `kind` de un archivo (XSS de editor a admin sirviendo HTML en `/api/admin/media/[id]/file`, o borrar una foto en uso). Ahora el PATCH solo admite `alt`, `credit` y `bw_filter`, y el archivo se sirve con el tipo de su extensión y `CSP: sandbox`.
- **Media, código (hechos en `fix/endurecimiento-seguridad`, 2026-12-15)**:
  - **M1 (hecho)**: límite de subidas abiertas por usuario (`2`) y global (`5`), retención reducida a 4 h, `DELETE /api/admin/uploads/[id]` con cancelación automática desde el cliente y rate limit por IP.
  - **M2 (hecho)**: `claimUpload` atómico en `complete`, orden atómico de galería en un único `UPDATE`, guarda atómica SQL de último administrador activo en `updateUserRole` y `softDeleteUser`, y cálculo de hash/comprobaciones antes de quemar la invitación (con reversión si falla el alta).
  - **M3 (hecho)**: `runRetentionPurges` aísla cada estrategia en `try/catch` para no bloquear la publicación diaria, más rate limit en `/api/cron/daily`.
  - **M4 (hecho)**: registro en `audit_log` de `auth.login_failed`, `auth.2fa_failed` y `account.delete_failed`.
  - **M5 (hecho)**: `sanitizeErrorForLog` en `responses.ts` y `retention.ts` para omitir `query` y `params` SQL en los logs.
  - Extra resueltos: lista blanca contra `registry` y `Object.hasOwn` en `PATCH /api/admin/modules`, y rate limit + bloqueo en `DELETE /api/account`.
- **Media, web (hechos en `develop`, 2026-12-15)**:
  - **(hecho)** Fichas de conciertos pasados con rótulo «Concierto ya celebrado» sobre el título (conservando los precios históricos del cartel).
  - **(hecho)** La descripción de `/conciertos` cambia a `concerts.seo.description.past` cuando no hay próximas fechas anunciadas.
  - **(hecho)** El `performer` del JSON-LD `MusicEvent` en páginas de concierto incluye `@type: 'MusicGroup'` y `name: 'A-49'` junto a `#banda`.
- **Baja (seguridad de backend hecha en `fix/endurecimiento-seguridad`, 2026-12-15; pulido web parcial el 2026-12-15)**:
  - **(hecho)** Anti-replay TOTP en `/api/auth/2fa` (`verifyTotpStep` + `totp-used` 120 s) y secreto de invitación mínimo 160 bits (`>= 32` Base32).
  - **(hecho)** `?v=<path>` en `mediaFileUrl` para evitar caché de 24 h tras sustituir.
  - **(hecho)** `verifyDummyPassword` en cuentas bloqueadas al intentar login.
  - **(hecho)** `DbSessionResolver` reutiliza `locals.principal` cuando `sessionLoader` ya la resolvió.
  - **(hecho)** `createMedia` valida con `mediaCreateSchema` antes de `storage.put`; `sitePathSchema` prohíbe `..`.
  - **(hecho)** `users.invited` ya no guarda `email` en `audit_log.diff`.
  - **(hecho)** `public/favicon.ico` generado desde `favicon.png`; `Cache-Control` en `/img/(.*)` y `/og/(.*)` en `vercel.json`; primer cartel de `/conciertos` con carga `eager` y `fetchpriority="high"`.
  - **(hecho, `fix/pulido-final`, 2026-12-16)** Duplicados unificados: rutas de media del panel en `core/content/mediaPaths.ts`, `SAFE_METHODS` en `core/http/methods.ts`, un solo `parseFlag` para `BACKEND_ENABLED` y `PUBLIC_FORMS_ENABLED`, y `moduleResource` en `core/auth/rbac.ts`.
  - **(hecho, 2026-12-16)** README al día (panel encendido, fotos sin usar, YouTube, modo blanco, rutas).
  - **(hecho, 2026-12-16)** `/banda` y demás páginas sin barra final redirigen con 308 a la canónica (`vercel.json`, probado en `src/core/vercel-redirects.test.ts`).
  - **(hecho, 2026-12-16)** El enlace de los vídeos de YouTube sale limpio (`cleanYoutubeUrl`): sin `?si=` ni otros parámetros de seguimiento; conserva `t`.
- **Contenido (decide el usuario)**: no hay forma de escuchar a la banda (ni vídeo); el dossier y el rider no llevan la web ni un contacto técnico; el dossier pesa 15 MB (recomprimible a 2–4 MB) y tiene "04" repetido; los textos mezclan estilos y personas.
- **Descartado**: formato de fecha (decisión del usuario), bio corta, `startDate` sin hora (ADR-0002 §5), Instagram de los miembros, correo oculto, `/admin/login` (ya lleva `noindex`).

### Ampliaciones para el final (si da tiempo)
Peticiones del usuario (2026-12-09) que no entran en el MVP. Se hacen al final, después del Hito 2 y solo si da tiempo; no bloquean ningún WP.
- **AMP-1 · Redes de cada miembro**: hecho (Instagram de cada miembro, 2026-12-10). un enlace a sus redes bajo cada retrato de `/banda` y en el JSON-LD de cada `Person` (`sameAs`).
  - Necesita: los perfiles de cada miembro, dados por el usuario (§6).
  - Toca: el esquema de `members` (lista de redes), el retrato de `ui/`, el JSON-LD de miembros y el panel.
- **AMP-2 · Ficha de cada miembro**: `/banda/[miembro]`, como ya prevé la ruta de WP13. Solo se genera para quien tenga bio (R-04b).
  - Necesita: la bio de cada miembro, escrita o aprobada por la banda.
  - Toca: `routes.ts` y `components/` de `members`, el enlace desde el retrato, el sitemap y BreadcrumbList.

---

## 2. Matriz de trazabilidad (MVP)

WP principal en negrita.

| Requisito | WP |
|---|---|
| RF-01 Inicio | **WP5** (Hito 1), **WP13** (MVP), WP6, WP9 |
| RF-02 Banda | **WP13**, WP6 (datos) |
| RF-03 Conciertos | **WP6**, WP2, WP5, WP13 |
| RF-04 Ficha de concierto | **WP13**, WP6, WP9 (galería) |
| RF-05 ICS | **WP6**, WP13 (enlaces) |
| RF-09 Galerías | **WP9**, WP1, WP7 |
| RF-10 Noticias + RSS | **WP9**, WP10 |
| RF-11 Prensa | **WP13**, WP6 |
| RF-12 Newsletter | **WP8** (oculta sin correo) |
| RF-13 Contacto | **WP8** (formulario, oculto sin correo), WP5 (parte estática), WP1 ("Ver correo") |
| RF-15 ES/EN | **WP2**, **WP10** |
| RF-20 `/epk` | **WP9**, WP1 |
| RF-21 Kit de prensa | **WP9**, WP7 |
| RF-22 Rider, stage plot, hospitality | **WP9**, WP7 |
| RF-23 Contratación | **WP8** (oculta sin correo) |
| RF-30 Panel | **WP7**, WP4 (API) |
| RF-31 Cuentas | **WP4**, WP7 |
| RF-32 Correo sin BD | **WP8** |
| RF-33 Suscriptores | **WP8**, WP7 |
| RF-34 Publicación automática | **WP3**, WP2, WP4, WP6, WP9, WP10 |
| RF-35 Imágenes con variantes | **WP3** (`GitHubRepoStorage`, `<Picture>`), WP4, WP7 (reducción en el navegador) |
| RF-37 Auditoría | **WP4**, WP7 |
| RF-40 JSON-LD | **WP2**, WP6, WP9, WP13 |
| RF-41 SEO por página | **WP2**, WP10 |
| RF-42 Legal | **WP11** |
| RF-43 404 | **WP5** |
| RF-44 Módulos | **WP0**, WP2, WP4, WP7 |
| RNF-01 Rendimiento | **WP5**, WP12, WP0 |
| RNF-02 Fluidez | **WP1**, WP5, WP12 |
| RNF-03 Accesibilidad | **WP1**, WP5, WP7, WP13, WP0 |
| RNF-04 SEO | **WP2**, WP5, WP6, WP13 |
| RNF-05 Seguridad web | **WP11**, WP0, WP3, WP4 |
| RNF-06 Seguridad de cuentas | **WP4** (avisos por correo pospuestos) |
| RNF-07 Protección de datos | **WP8**, WP11, WP4 |
| RNF-08 Cookies | **WP1**, WP4, WP8, WP0, WP11 |
| RNF-09 Coste | **WP3** |
| RNF-10 Disponibilidad | **WP3**, WP8 |
| RNF-11 Mantenibilidad (texto ajustado en ADR-0002, R-06) | **WP0**, WP3 (`drizzle-zod`), todos |
| RNF-12 Calidad | **WP0**, QA |
| RNF-13 i18n | **WP2**, WP1, WP10 |
| RNF-14 Veracidad | **VC**, WP2 (test de aprobación), WP0 |
| RNF-15 Marca | **WP5**, WP1, WP13 |
| CU-01 | **WP13**, WP5, WP6 |
| CU-02 | **WP6**, WP13 |
| CU-04 | **WP9** |
| CU-05 | **WP9** |
| CU-06 | **WP8** |
| CU-07 | **WP8** |
| CU-08 | **WP2**, WP10 |
| CU-09 | **WP9** |
| CU-10 | **WP9** |
| CU-11 | **WP8** |
| CU-12 (invitación con enlace entregado en mano) | **WP4**, WP7 |
| CU-13 (restablecimiento asistido) | **WP4** |
| CU-14 | **WP7**, WP4, WP3 |
| CU-15 | **WP7**, WP9 |
| CU-16 | **WP7**, WP9, WP8 |
| CU-17 | **WP7**, WP9 |
| CU-18 | **WP7**, WP4 |
| CU-19 | **WP4**, WP7 |
| CU-20 | **WP8**, WP2, WP3 |
| CU-21 | **WP2**, WP6, WP10 |

Fuera del MVP: RF-06/07/08 (latentes), RF-36 y RF-38 (futuro), adaptador de Resend (cuando haya dominio).

---

## 3. Mapa de archivos

### 3.1 Archivos compartidos

| Archivo | Dueño | Cómo se integran los demás |
|---|---|---|
| `package.json`, lockfile | C | WP0 instala las dependencias de las oleadas 1-2. Una dependencia nueva va en un commit aislado `chore(deps)`; el orquestador regenera el lockfile al integrar. |
| `astro.config.ts`, `tsconfig.json`, ESLint, Prettier, Vitest, Playwright, Lighthouse, CI | C | Solo el dueño los cambia; los demás se lo piden al orquestador. |
| `vercel.json` | C | WP0 (cabeceras), WP3 (`ignoreCommand`), WP8 (cron), WP11 (CSP). |
| `.env.example` | C | WP3, WP4, WP8. |
| `src/middleware.ts` | C | WP3 lo crea; WP4 lo amplía. |
| `src/modules/index.ts`, `src/core/modules.ts` | C (WP0) | Descubrimiento por `glob`: un módulo es una carpeta; nadie edita estos archivos para registrarse. |
| `src/core/capabilities.ts` | C (WP3) | Los demás solo leen. |
| `src/core/i18n/*` | B | A escribe en `src/ui/i18n.json`; cada módulo, en su `i18n.json`. |
| `src/core/seo/*` | B | WP0 fija `SeoInput`; A usa `<Seo>` en `BaseLayout`. |
| `src/core/content/ContentService.ts`, `seeds/` | B | C implementa `DbSource` en `src/core/repo/`. |
| `src/core/config/site.ts` | B (lo crea C en WP0) | Única fuente de datos de la banda y de la URL canónica; cambios con el VC. |
| `src/core/db/**` | C | B no genera migraciones: pide las columnas a C. |
| `src/layouts/`, `src/ui/`, `src/client/`, `src/styles/` | A | B y C solo los usan. |
| `src/modules/{members,concerts,press,contact}/components/HomeSection*.astro` | A (WP5) | El resto de esos módulos es de B (WP6). `contact/` amplía C (WP8: formulario) en otra oleada. |
| `src/modules/{members,concerts,press,contact}/components/{Page,Detail}*.astro` | B (WP13) | — |
| `src/assets/media/`, `public/media/docs/` | Panel (commits `media:` en `main`) | Ningún agente los edita; llegan a `develop` por el merge de `main`. |
| `docs/textos-pendientes.md` | JP (estructura) | Cada WP escribe solo en su sección; el orquestador marca las aprobaciones del usuario. |
| `docs/fuentes.md` | VC | — |
| Resto de `docs/` | JP | — |
| `tests/e2e/` | QA | Los programadores no lo editan. |
| `README.md` (raíz) y `src/README.md` | C | Un WP puede corregir las líneas que su propio cambio deja obsoletas (rutas, archivos retirados), y lo indica en su informe. Las secciones nuevas o los cambios de contenido, solo el dueño. |

### 3.2 Archivos por WP

| WP | Crea o modifica | No toca |
|---|---|---|
| WP0 (C) | raíz (configs, `package.json`, `vercel.json`, `.env.example`), `public/`, `.github/`, `src/core/{modules.ts,i18n/index.ts,i18n/locales.ts,seo/types.ts,seo/Seo.astro,content/,config/site.ts,domain/types.ts,repo/Repository.ts}`, `src/modules/index.ts`, provisionales en `src/pages/`, `src/layouts/` y `src/styles/` | — |
| WP1 (A) | `src/styles/`, `src/ui/`, `src/client/`, `src/layouts/` | `src/core/`, `src/modules/`, `src/pages/` |
| WP2 (B) | `src/core/{i18n,seo,domain,content}/`, `src/core/config/site.ts`, sitemap y robots en `src/pages/`, retira `public/{robots.txt,sitemap.xml}` | `src/ui/`, `src/core/{db,repo,http,adapters,events,media,capabilities.ts}` |
| WP3 (C) | `src/core/{db,repo,http,adapters,events,media}/`, `src/core/capabilities.ts`, `src/middleware.ts`, `src/pages/api/altcha/`, `vercel.json`, `.env.example`, `package.json` (scripts db) | `src/core/{i18n,seo,domain,content}/`, `src/ui/` |
| WP4 (C) | `src/core/auth/`, `src/core/http/steps/`, `src/core/db/schema/accounts.ts` + migración, `src/middleware.ts`, `src/pages/api/{auth,account,admin}/`, pantallas de acceso en `src/pages/admin/`, `scripts/admin-bootstrap.ts` | `src/ui/`, `src/modules/` |
| WP5 (A) | `src/pages/[...lang]/`, `src/pages/404.astro`, `src/layouts/`, `src/ui/`, `src/client/`, `src/modules/*/components/HomeSection*.astro`; borra `src/pages/index.astro` | el resto de `src/modules/`, `src/core/` |
| WP6 (B) | `src/modules/{members,concerts,press,contact}/` salvo `components/`, `src/pages/conciertos*.ics.ts`, `src/core/content/seeds/` | `components/`, `src/ui/`, `src/core/db/` |
| WP7 (A) | `src/pages/admin/` (salvo las pantallas de acceso, que solo retoca), `src/admin/`, `src/ui/` | `src/pages/api/`, `src/core/` |
| WP8 (C) | `src/modules/{booking,newsletter}/`, `src/modules/contact/{schema.ts,components/ContactForm.astro,index.ts}`, `src/core/db/schema/subscribers.ts` + migración, `src/core/privacy/`, `src/pages/api/{contact,booking,newsletter,cron}/`, `src/pages/api/admin/newsletter/`, `vercel.json` (cron) | `src/pages/admin/`, `src/admin/`, `src/ui/` |
| WP13 (B) | `src/modules/{members,concerts,press,contact}/{routes.ts,components/Page*,components/Detail*}`, `index.ts` de esos módulos | `HomeSection*.astro` (pide cambios a A), `src/ui/` |
| WP9 (B) | `src/modules/{epk,gallery,news}/`, RSS y ZIP en `src/pages/` | `src/ui/`, `src/pages/admin/` |
| WP10 (B) | `src/core/i18n/`, `i18n.json` de módulos, `src/core/seo/og-image.ts`, `routes.ts` (slugs EN) | `src/ui/` |
| WP11 (C) | `src/modules/legal/`, `vercel.json`, CSP en `astro.config.ts` | `src/ui/` |
| WP12 (A) | `src/ui/`, `src/client/`, `src/styles/`, `src/layouts/` | `src/modules/`, `src/core/` |

Dentro de cada oleada no hay choques. Las dos ramas de B en la oleada 3 (WP13 y WP9) van seguidas, no a la vez. Si un WP necesita un archivo de otro dueño, lo pide al orquestador.

---

## 4. Definición de terminado (todos los WP)

1. Rama `feat/wpN-…` creada desde `develop` (con `main` ya mezclado); toca solo los archivos de su fila en §3.
2. `lint`, `check`, `test` y `build` en verde en local y en CI. E2E de los CU del WP en verde. axe sin fallos. Lighthouse CI en las páginas que existan.
3. Tests unitarios de toda la lógica nueva, junto al código.
4. Sin duplicación:
   - estilos solo en `tokens.css` + `ui/`;
   - datos de la banda y URL canónica solo en `site.ts`;
   - reglas solo en `domain/`;
   - head solo con `SeoBuilder`;
   - modelo solo en las tablas de Drizzle, con la Zod base de `drizzle-zod` y su refinamiento en `schema.ts`;
   - formularios solo con `FieldFactory`;
   - ningún texto fijo en componentes.
5. Patrones del diseño respetados. Ningún módulo importa un proveedor concreto. Lo que depende del correo consulta `capabilities`.
6. Reglas del brief:
   - texto idéntico con fuente;
   - nada que no exista;
   - cero cookies en la web pública;
   - correo nunca en HTML ni en JSON-LD;
   - desambiguación;
   - sin traducciones propias;
   - `prefers-reduced-motion`;
   - fotos sin cambiar.
7. Textos nuevos registrados en `docs/textos-pendientes.md` (en la sección del WP); no llegan a `main` sin aprobar.
8. Seguridad: Zod en el servidor, sin secretos en el repo (solo `.env.example`), errores genéricos.
9. Repo limpio: sin `.claude/`, `launch.json`, páginas de prueba ni notas. Sin tocar `src/assets/media/` ni `public/media/docs/`. Servidores locales parados.
10. Commits pequeños en español, terminados en `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Sin push, sin `--force`, sin reescribir historial.
11. QA apto, VC apto y revisión del JP antes de integrar.

---

## 5. Riesgos y decisiones abiertas

### 5.1 Resueltos (ADR-0002)
R-01 (WP12), R-02, R-03 (Hito 1 de una página + WP13), R-04, R-04b, R-05, R-06, R-07, R-08, R-09, R-10 y R-11 (correo nulo, media en el repo), R-12, R-13, R-14, R-15 (ADR-0004), R-16, R-17, R-18, R-19 y R-21.

### 5.2 Siguen abiertos
- **R-20** El plan Hobby de Vercel es para uso no comercial, y las contrataciones lo rozan. La salida es Cloudflare Pages.
- **R-22** La URL canónica depende del dominio, que sigue pendiente. Al cambiarlo: `site.ts`, reconstruir y reenviar el sitemap.
- **R-23** Resuelto (2026-12-11): los archivos que no se reducen en el navegador (PDF, o JPG y PNG del kit de prensa) se suben por trozos de 3,5 MB, hasta 40 MB (`/api/admin/uploads`); los de más de 10 MB van al repositorio con la API de datos de git.
- **R-24** El token de GitHub del panel puede escribir en el repositorio. Mitigaciones:
  - token fine-grained solo de este repo (`contents`);
  - rutas, extensiones y tipo comprobados;
  - nombres únicos;
  - cuentas con 2FA;
  - rotación del token si hay sospecha.
  - Riesgo residual: si alguien compromete el panel, puede escribir en las rutas de media.
- **R-25** Los commits del panel en `main` obligan a hacer merge de `main` en `develop` con frecuencia (hecho por última vez el 2026-12-11). Las vistas previas deben escribir en `GITHUB_BRANCH` ≠ `main`. El repositorio crecerá con las fotos.
- **R-26** Si Vercel no permite saltar el build de los commits `media:`, cada subida despliega (ver la alternativa en ADR-0002 §1.2). El plan Hobby limita los despliegues diarios.
- **R-27** Las funciones del correo (RF-12, RF-13 formulario, RF-23, RF-32, RF-33) y los avisos de RNF-06 no se podrán comprobar en producción hasta que haya dominio. El Hito 2 los acepta con e2e en entorno de prueba.
- **R-28** La oleada 3 carga más a B (WP13 + WP9 seguidos). Si se retrasa, WP9 puede pasar a la oleada 4 junto a WP10.
- **R-29** Resuelto (ADR-0002 §5): rayas actuales más menú a pantalla completa con anclas en el Hito 1.
- **R-30** Resuelto (ADR-0002 §5): vale lo publicado en `main`; lo que no consta no se muestra. No bloquea WP6 ni WP13.

---

## 6. Datos y materiales que hay que pedir al usuario

| Dato o material | Lo necesita | Oleada |
|---|---|---|
| Confirmar la interpretación de "menú incluido" (R-29) | WP5 | 2 |
| Respuestas a `docs/fuentes.md` §8 (miembros, conciertos, prensa, fotos) | WP6, WP13 | 2-3 |
| Crear las cuentas de Neon y Vercel y el token fine-grained de GitHub; los agentes no las crean | WP3 (integración), WP4 | 1-2 |
| Correo y nombre de la primera cuenta admin (para `admin:bootstrap`) | WP4, Hito 2 | 2-3 |
| Aprobación del mapa de páginas y de la opción para "El primer paso" (ADR-0002 §3) | WP13 | antes de la 3 |
| Aprobación de los textos de `docs/textos-pendientes.md` | WP4, WP5, WP7, WP8, WP11 | 2-4 (antes del Hito 2) |
| Rider, stage plot y hospitality aprobados, con versión y fecha | WP9 | 3 |
| Bio corta y larga del EPK, fotos HD, logo y dossier PDF; si el PDF lleva el correo (duda 19); vídeo si lo hay | WP9 | 3 |
| Galerías (fotos con crédito y alt) y noticias, si las hay | WP9 | 3 |
| Titular del aviso legal (nombre o asociación, NIF si lo hay, correo de contacto) | WP11 | 4 |
| Textos en inglés (contenido e interfaz) | WP10 | 4 |
| Dominio propio y correo de destino de contacto y contrataciones (activan `capabilities.mail`) | Activación del correo | Cuando lo haya |
| Perfiles de redes de cada miembro y, si se quieren fichas, su bio individual | AMP-1, AMP-2 | Al final, si da tiempo |
