# A-49 · Web de la banda

Web de A-49 hecha con [Astro](https://astro.build) y TypeScript. Las páginas públicas se generan
estáticas; la API y el panel de administración son funciones de Vercel (región `fra1`). En producción está encendido el
panel, sin formularios públicos (ver [Backend](#backend-base-de-datos-y-api)).

## Estructura

```
src/                  Código: núcleo, módulos, componentes, layouts y páginas (ver src/README.md)
public/               Archivos que se sirven tal cual
  img/                Logo, fotos de la sesión y del directo
  fonts/              Bebas Neue y Quicksand (alojadas aquí, sin Google Fonts)
  favicon.png         Icono de la pestaña
  apple-touch-icon.png  Icono al guardar la web en el móvil
  og-image.jpg        Imagen al compartir el enlace (WhatsApp, redes…)
tests/e2e/            Pruebas de extremo a extremo (Playwright)
scripts/preview.mjs   Vista previa local de la parte estática del build (npm run preview)
astro.config.ts       Configuración de Astro (Vercel, Preact, prefetch, idiomas y variables de entorno)
drizzle.config.ts     Esquema y migraciones de la base de datos (src/core/db/)
lighthouserc.json     Umbrales de Lighthouse CI (RNF-01)
playwright.config.ts  Pruebas e2e a 1440, 1024, 768 y 375 px, y 1024×6000
vercel.json           Cabeceras de seguridad, caché, redirección a la barra final, cron y región
.env.example          Variables de entorno previstas, sin valores
```

## Arrancar en local

Requiere Node.js `^22.23.4`, `^24.16.0` o `>=26.3.0` (lo piden Astro y el plugin de ESLint para Astro).

```sh
npm install
npm run dev          # http://localhost:4321
```

Para las partes con backend, copia `.env.example` a `.env` y rellena los valores.

## Backend (base de datos y API)

En producción el backend está encendido solo para el panel (desde el 11-12-2026). Mientras
`BACKEND_ENABLED` no valga `true` (vistas previas sin esa variable, pruebas), `/api/*` y `/admin/*`
responden 404 y la web es solo la parte estática.

Hay un segundo interruptor, `PUBLIC_FORMS_ENABLED`, para los formularios públicos (contacto,
contratación y newsletter). Sin él valiendo `true`, `/api/contact`, `/api/booking`,
`/api/newsletter*` y `/api/altcha/*` responden 404 y los formularios no se pintan, aunque el backend
esté encendido. Así se puede encender **solo el panel**, que únicamente usan los miembros de la
banda, sin tratar datos del público (los formularios necesitan además correo y textos legales).

### Encender solo el panel

1. En Vercel (**Project → Settings → Environment Variables**), primero solo en **Preview** para
   probar y después en **Production**:
   - `BACKEND_ENABLED=true`
   - `DATABASE_URL`: cadena de conexión de Neon (región UE)
   - `TOTP_ENCRYPTION_KEY`: 32 bytes aleatorios en base64 (`openssl rand -base64 32`). No se cambia
     una vez creada la primera cuenta: cifra los secretos del 2FA.
   - `IP_HASH_SECRET`: valor aleatorio largo
   - `CRON_SECRET` y `VERCEL_DEPLOY_HOOK_URL`: ya están en Production
   - `GITHUB_TOKEN` (fine-grained, solo este repositorio, `contents: write`), `GITHUB_REPO`
     (`J4DV3R/a49_epk`) y `GITHUB_BRANCH` (`main` en Production; en Preview, la rama de la vista
     previa)
   - **No** definir `PUBLIC_FORMS_ENABLED`, `ALTCHA_HMAC_KEY` ni las de correo.
2. En local, con `DATABASE_URL` en `.env` (sin subirlo): `npm run db:migrate`, `npm run db:seed` y
   `npm run admin:bootstrap -- --email … --name … --origin https://<dirección de la web>`. El último
   imprime el enlace de invitación de la primera cuenta, de un solo uso y válido 48 h.
3. Volver a desplegar (las variables se leen en el build) y, en una vista previa, entrar en
   `/admin`, guardar un cambio, publicar y comprobar que la web lo muestra.

**Sin correo** (`capabilities.mail = false`) el panel funciona igual: las invitaciones y los
restablecimientos de contraseña generan un enlace que el administrador ve en pantalla y entrega en
mano, y los avisos de inicio de sesión desde un dispositivo nuevo y de cambio de contraseña no se
envían (quedan en `audit_log` y en el log). Ninguna pantalla del panel depende de enviar correos.

- **Modelo de datos**: las tablas de Drizzle (`src/core/db/schema/`) son la única fuente de verdad
  (ADR-0003). Sus nombres de columna son los de las semillas, los esquemas y los formularios.
- **Primera puesta en marcha** (con `DATABASE_URL` en `.env`): `npm run db:migrate` crea las tablas y
  `npm run db:seed` carga las semillas de `src/core/content/seeds/` (se puede repetir sin duplicar).
- **De dónde lee la web su contenido** (`src/core/content/source.ts`):
  - Con el backend apagado, de las semillas del repositorio: el build no necesita base de datos.
    Así se construyen las vistas previas sin `BACKEND_ENABLED` y las pruebas.
  - Con `BACKEND_ENABLED=true` (producción), de la base de datos, que es donde guarda el panel. Así, al publicar
    (deploy hook), la web lleva lo guardado. Cada colección se lee una vez por build.
  - **Antes de encender el backend**, carga las semillas en la base de datos (`npm run db:seed`):
    a partir de entonces el contenido vive allí y las semillas ya no se publican.
  - Con el backend encendido nunca se vuelve a las semillas: si falta `DATABASE_URL` o la base de
    datos no responde, el build falla y sigue publicada la versión anterior.
  - `parity.test.ts` comprueba que las semillas cargadas en la base de datos dan a las páginas
    exactamente lo mismo que leídas del repositorio.
- **No vuelvas a ejecutar `npm run db:seed` en producción** una vez encendido el panel: actualiza
  las filas que ya existen con los datos de las semillas y desharía lo cambiado desde el panel
  (textos, fotos sustituidas…).
- **Cambiar el esquema**: edita `src/core/db/schema/`, ejecuta `npm run db:generate` y sube la
  migración nueva junto con el cambio. Nunca se editan migraciones ya aplicadas.
- **En producción son obligatorias** `DATABASE_URL` e `IP_HASH_SECRET`, y `ALTCHA_HMAC_KEY` si los
  formularios públicos están encendidos (ver `.env.example`); sin ellas, el rate limit y el
  anti-replay quedan en memoria o los formularios responden 503.
- **Pruebas**: la base de datos se prueba con PGlite (Postgres en memoria) y la API de GitHub con
  respuestas simuladas; no hace falta cuenta de Neon ni tokens.
- **Comprobación de origen**: la hace `src/middleware.ts` (`originCheck`), no Astro
  (`security.checkOrigin: false`): rechaza con 403 cualquier petición de otro sitio que modifique
  datos, también en JSON, y todas las respuestas de `/api` y `/admin` llevan `no-store`.
- **Contenido sin estado de publicación** (`media`, `venues`, `gallery_items`): `DbSource` los
  devuelve todos. Que solo se use lo que enlaza contenido publicado le toca a cada módulo en WP6
  (lee los medios, salas o fotos a partir de sus registros publicados).

### Archivos e imágenes desde el panel

- **Biblioteca** (`/admin/media`): subir fotos y archivos, ver dónde se usa cada uno ("Se usa en…"),
  cambiar su texto alternativo y crédito, **sustituirlo** y borrarlo.
  - Sustituir conserva el id, así que el archivo cambia en todos los sitios donde se usa. El
    archivo nuevo y el borrado del anterior van en un solo commit `media:`.
  - Un archivo que la web usa no se puede borrar (409): primero se quita de esos sitios o se
    sustituye.
- **Formularios**: los campos de foto, cartel o documento abren un selector con la biblioteca en
  miniatura y la opción de subir uno nuevo.
- **Galerías**: en la ficha de una galería guardada se añaden, ordenan y quitan sus fotos, con pie de
  foto.
- **Textos de las páginas** (`/admin/bloques`): título, párrafos y foto de cada bloque.
  - No se crean, borran ni pasan a borrador, porque las páginas los necesitan todos.
  - Los párrafos con clave (`instrumentos`) se pueden cambiar, pero no quitar.
- **Logo e imagen para compartir**: son los elementos `logo` e `imagen-compartir` de la biblioteca.
  - Se cambian con "Sustituir archivo".
  - Con ellos se generan el logo de la portada, `/og/logo.jpg` (JSON-LD), `/og/web.jpg` (OG) y las
    imágenes para compartir de cada concierto.
  - Si aún no están en la base de datos, se usan los archivos de siempre de `public/`.
- **Tamaños**: las fotos para la web se reducen en el navegador antes de subirlas. Los documentos y
  archivos descargables (PDF, o JPG y PNG para el kit de prensa) admiten hasta 40 MB. Por encima de
  3,5 MB se suben por trozos (`/api/admin/uploads`, tablas `uploads` y `upload_chunks`, con purga
  diaria de los abandonados).
- **Dónde quedan y cómo salen en la web**:
  - Las fotos van a `src/assets/media/<año>/` y el build genera sus versiones WebP y AVIF (de 400 a
    2000 px).
  - Los documentos van a `public/media/docs/` y se sirven tal cual en `/media/docs/…`.
  - Si la base de datos apunta a una foto que no está en el repositorio y alguna página la usa, el
    build falla: nunca se publica una foto rota. Si no la usa nadie, se omite con un aviso en el log.
- **Migración 0006** (subidas por trozos, logo e imagen para compartir): aplicada en producción el
  11-12-2026. Una migración nueva se aplica igual, con `npm run db:migrate`, antes de publicar el
  código que la usa.
- **Sustituir un archivo** hace dos commits `media:` (subir el nuevo y, tras actualizar la base de
  datos, borrar el anterior), así que lanza dos despliegues.

### Publicación y commits de media

Cada cambio de contenido lanza el deploy hook de Vercel (como mucho una vez cada 60 s). Las fotos y
documentos que sube el panel se guardan con un commit `media: …` en `GITHUB_BRANCH`, y ese commit
también despliega la web.

- **No se usa `ignoreCommand`** (ADR-0002 §1.2 lo preveía para no desplegar dos veces): la regla de
  "ignored build step" de Vercel también cancela los despliegues lanzados por un deploy hook, y no
  hay ninguna variable que distinga un hook de un push. Con ella, publicar contenido dejaría de
  funcionar.
- **Alternativa**: el commit de media cuenta como publicación. Al subir un archivo se emite
  `media.committed`, que anota la publicación en `settings.last_publish_at`; así el deploy hook no
  se lanza otra vez en los 60 s siguientes y no hay dos despliegues seguidos.
- **Pendiente**: validarlo en una vista previa de Vercel antes del Hito 2 (subir un archivo, guardar
  contenido y comprobar que hay un solo despliegue). El ADR lo actualiza el JP.

## Scripts

| Script                | Qué hace                                                                                      |
| --------------------- | --------------------------------------------------------------------------------------------- |
| `npm run dev`         | Servidor de desarrollo con recarga                                                            |
| `npm run build`       | Genera la web en `dist/` y la salida de Vercel en `.vercel/`                                  |
| `npm run preview`     | Sirve la parte estática del build (`.vercel/output/static`); `/api` y `/admin` dan 404        |
| `npm run check`       | Comprobación de tipos (`astro check`)                                                         |
| `npm run lint`        | ESLint y formato con Prettier                                                                 |
| `npm run format`      | Aplica el formato de Prettier                                                                 |
| `npm test`            | Pruebas unitarias (Vitest)                                                                    |
| `npm run test:e2e`    | Pruebas e2e y de accesibilidad (Playwright + axe; antes: `npx playwright install chromium`)   |
| `npm run lhci`        | Lighthouse CI sobre el build (antes: `npm run build`)                                         |
| `npm run db:generate` | Genera las migraciones a partir del esquema de Drizzle                                        |
| `npm run db:migrate`  | Aplica las migraciones (necesita `DATABASE_URL`)                                              |
| `npm run db:seed`     | Carga las semillas de `src/core/content/seeds/` en la base de datos (necesita `DATABASE_URL`) |

La integración continua (`.github/workflows/ci.yml`) ejecuta lint, check, test, build, e2e con axe y
Lighthouse CI en cada push, en cualquier rama, y en cada pull request.

## Publicación (Vercel)

La web está publicada en Vercel, conectada al repositorio de GitHub `J4DV3R/a49_epk`: **https://whatthea49.vercel.app**
(la dirección anterior, `a49epk.vercel.app`, redirige a esta).

Cada `git push` a `main` la vuelve a publicar sola en uno o dos minutos; las demás ramas generan una
vista previa con su propia dirección, sin tocar la web publicada. No hace falta activar GitHub Pages:
tener la misma web en dos direcciones solo confunde a Google.

### Reconstrucción diaria

Vercel Cron llama cada día a las 03:00 UTC a `/api/cron/daily` (`vercel.json`). Es la única ruta de
`/api` que funciona con el backend apagado, y solo responde si la petición lleva `CRON_SECRET`.

- **Con el backend apagado**: solo lanza el deploy hook (`VERCEL_DEPLOY_HOOK_URL`) para volver
  a generar la web. Así, el día después de un concierto este pasa solo a "anteriores" y pierde las
  entradas y el botón de calendario, sin tocar nada.
- **Con el backend encendido** (producción): además borra los datos personales que han cumplido su plazo de
  conservación.
- Las dos variables se configuran en Vercel (**Project → Settings → Environment Variables**), nunca en
  el repositorio. Sin `VERCEL_DEPLOY_HOOK_URL` el cron responde bien, pero no reconstruye nada.

## Añadir un concierto (sin panel)

En producción los conciertos se añaden desde el panel (`/admin`); si la sala es nueva, se crea antes
en **Salas**. Esto es solo para el backend
apagado (vistas previas y pruebas), donde el contenido sale de las semillas de `src/core/content/seeds/`. Un
concierto nuevo es un registro en `concerts.json`; su sala va en `venues.json` y su cartel en
`media.json` (con los archivos en `public/img/`). Al subirlo a `main`, la web se publica sola.

Cada concierto lleva los datos del cartel: quién toca y dónde, la imagen del cartel, la fecha, la
hora de puertas y la sala. Todo dato nuevo necesita su fuente en `docs/fuentes.md`.

- La hora de puertas va en `doors_at`. La hora de inicio (`starts_at`) solo se pone si la banda la
  da; si no, Google recibe la fecha sin hora.
- Las horas llevan la zona horaria de España: `+01:00` en invierno y `+02:00` en verano.
- La dirección de la sala (`address`) solo si consta en una fuente.
- El enlace de entradas solo se muestra mientras el concierto es futuro: cuando pasa, la
  reconstrucción diaria lo quita sola (no hay que borrarlo a mano).

Google solo destaca los conciertos futuros.

## Cambiar una foto o una fuente

- Con el panel encendido, las fotos y los documentos se cambian desde `/admin/media` ("Sustituir
  archivo"). Lo que sigue es para cambiarlos a mano en el repositorio.
- Fotos (`public/img/`): el navegador las vuelve a comprobar en cada visita, así que puedes sustituir un archivo con el mismo nombre.
  - Cada foto tiene varias versiones de distinto ancho (`-800`, `-1400`…), listadas en `media.json`. Al cambiar una foto hay que sustituir **todas** sus versiones, con las mismas medidas.
  - Algunas fotos tienen también versión AVIF (campo `avif` en `media.json`, por ejemplo `grupo-bosque-bn-800.avif`). El navegador la prefiere a la WebP, así que si solo cambias la WebP seguirá viéndose la foto antigua: genera también las AVIF. Las pruebas comprueban que existen y que tienen las mismas medidas, no que sean la misma foto.
- Documentos del EPK (`public/media/docs/`): PDF sin el correo escrito (las pruebas lo comprueban). Al sustituir uno, actualiza su `size` en `media.json`.
- Fuentes (`public/fonts/`): se guardan un año en el navegador. Si alguna vez cambias una, ponle otro nombre al archivo y actualízalo en `src/styles/fonts.css`.

## Vídeos de YouTube

- En los textos del panel (párrafos de los bloques, noticias, EPK), una línea que solo contiene un enlace
  de YouTube se muestra como reproductor. En prensa, igual con una mención cuyo enlace es de YouTube.
- El reproductor (`youtube-nocookie.com`) no se carga hasta que se pulsa. Antes solo se ve la
  portada: la foto de la mención o, si no tiene, la miniatura de YouTube (`i.ytimg.com`).
- El enlace sale limpio (`youtube.com/watch?v=…`), sin los parámetros que YouTube añade al
  compartir (`?si=…`). Solo se conserva el minuto de inicio (`t`).

## Modo blanco

El botón fijo de arriba alterna entre el tema oscuro (el de siempre) y el modo blanco. La preferencia
se guarda en el navegador (`localStorage`, clave `a49-theme`), sin cookies. Sin JavaScript el botón
no aparece y la web se ve en oscuro.

## Rutas sin barra final

Las páginas tienen su dirección canónica con barra final (`/banda/`). `vercel.json` redirige con un
308 las direcciones sin ella (`/banda` → `/banda/`), salvo `/api`, `/admin`, los recursos (`/_astro`,
`/img`, `/og`, `/fonts`, `/media`), los enlaces del boletín y los archivos con extensión. Lo prueba
`src/core/vercel-redirects.test.ts`.

## Correo

El correo no va escrito en el HTML ni en los datos estructurados para Google (la otra banda A-49 usa
@a49rockband en redes y Google podría mezclarlas): el botón **Ver correo** lo muestra al pulsarlo.

## Dominio propio (opcional)

1. Compra el dominio (por ejemplo `a49banda.com`) y añádelo en Vercel: **Project → Settings → Domains**. Vercel te dice qué registros DNS poner en tu proveedor y activa HTTPS solo.
2. Cambia `url` en `src/core/config/site.ts` por la nueva dirección. Es la única fuente de la URL canónica: de ahí la toman la configuración de Astro y todas las URL completas (canonical, Open Graph, datos para Google y sitemap). `robots.txt` y los sitemaps (`/sitemap.xml`, uno por idioma) se generan en el build con ella.
3. En Google Search Console, añade el dominio nuevo y vuelve a enviar el sitemap.
