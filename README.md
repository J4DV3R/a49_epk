# A-49 · Web de la banda

Web de A-49 hecha con [Astro](https://astro.build) y TypeScript. Las páginas públicas se generan
estáticas; la API y el panel de administración se ejecutarán como funciones de Vercel (región `fra1`).

## Estructura

```
src/                  Código: núcleo, módulos, componentes, layouts y páginas (ver src/README.md)
public/               Archivos que se sirven tal cual
  img/                Logo, fotos de la sesión y del directo
  fonts/              Bebas Neue y Quicksand (alojadas aquí, sin Google Fonts)
  favicon.png         Icono de la pestaña
  apple-touch-icon.png  Icono al guardar la web en el móvil
  og-image.jpg        Imagen al compartir el enlace (WhatsApp, redes…)
  robots.txt          Permiso para buscadores y dirección del sitemap
  sitemap.xml         Provisional: se generará en el build
tests/e2e/            Pruebas de extremo a extremo (Playwright)
astro.config.ts       Configuración de Astro (adaptador de Vercel e idiomas)
vercel.json           Cabeceras de seguridad, caché de fuentes y región
.env.example          Variables de entorno previstas, sin valores
```

La web de una sola página anterior está en la rama `main` (`git show main:index.html`).

## Arrancar en local

Requiere Node.js 22.23.4 o superior (recomendado 24).

```sh
npm install
npm run dev          # http://localhost:4321
```

Para las partes con backend, copia `.env.example` a `.env` y rellena los valores.

## Scripts

| Script             | Qué hace                                                           |
| ------------------ | ------------------------------------------------------------------ |
| `npm run dev`      | Servidor de desarrollo con recarga                                 |
| `npm run build`    | Genera la web en `dist/` y la salida de Vercel en `.vercel/`       |
| `npm run preview`  | Sirve el resultado del build                                       |
| `npm run check`    | Comprobación de tipos (`astro check`)                              |
| `npm run lint`     | ESLint y formato con Prettier                                      |
| `npm run format`   | Aplica el formato de Prettier                                      |
| `npm test`         | Pruebas unitarias (Vitest)                                         |
| `npm run test:e2e` | Pruebas e2e (Playwright; antes: `npx playwright install chromium`) |

La integración continua (`.github/workflows/ci.yml`) ejecuta lint, check, test y build en cada push
y pull request a `develop` y `main`.

## Publicación (Vercel)

La web está publicada en Vercel, conectada al repositorio de GitHub `J4DV3R/a49_epk`: **https://a49epk.vercel.app**

Cada `git push` a `main` la vuelve a publicar sola en uno o dos minutos; las demás ramas generan una
vista previa con su propia dirección, sin tocar la web publicada. No hace falta activar GitHub Pages:
tener la misma web en dos direcciones solo confunde a Google.

## Añadir un concierto (provisional)

Hasta que esté el panel de administración, los conciertos se añaden en el código. Con el panel se
crearán desde un formulario y la web se publicará sola; esta sección se actualizará entonces.

Para Google, cada concierto debe llevar con los datos del cartel: quién toca y dónde, la imagen del
cartel, fecha y hora de puertas con la zona horaria de España (`+01:00` en invierno y `+02:00` en
verano), la sala y los precios con el enlace de venta. Google solo destaca los conciertos futuros.

## Cambiar una foto o una fuente

- Fotos (`public/img/`): el navegador las vuelve a comprobar en cada visita, así que puedes sustituir un archivo con el mismo nombre.
- Fuentes (`public/fonts/`): se guardan un año en el navegador. Si alguna vez cambias una, ponle otro nombre al archivo y actualízalo en `src/styles/fonts.css`.

## Correo

El correo no va escrito en el HTML ni en los datos estructurados para Google (la otra banda A-49 usa
@a49rockband en redes y Google podría mezclarlas): el botón **Ver correo** lo muestra al pulsarlo.

## Dominio propio (opcional)

1. Compra el dominio (por ejemplo `a49banda.com`) y añádelo en Vercel: **Project → Settings → Domains**. Vercel te dice qué registros DNS poner en tu proveedor y activa HTTPS solo.
2. Cambia `site` en `astro.config.ts` por la nueva dirección; de ahí saldrán las URL completas (canonical, Open Graph, datos para Google y sitemap). Mientras `robots.txt` y `sitemap.xml` sigan en `public/`, cámbialas también en ellos.
3. En Google Search Console, añade el dominio nuevo y vuelve a enviar el sitemap.
