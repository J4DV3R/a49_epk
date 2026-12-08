# A-49 · Web de la banda

Web estática de A-49 (HTML, CSS y JavaScript, sin dependencias ni compilación).

## Estructura

```
index.html            Página completa (estilos y scripts incluidos)
img/                  Logo, fotos de la sesión y del directo
fonts/                Fuentes Bebas Neue y Quicksand (alojadas aquí, sin Google Fonts)
favicon.png           Icono de la pestaña
apple-touch-icon.png  Icono al guardar la web en el móvil
og-image.jpg          Imagen al compartir el enlace (WhatsApp, redes…)
robots.txt            Permiso para buscadores y dirección del sitemap
sitemap.xml           Lista de páginas para Google Search Console
```

## Publicación (Vercel)

La web está publicada en Vercel, conectada al repositorio de GitHub `J4DV3R/a49_epk`: **https://a49epk.vercel.app**

Cada `git push` a `main` la vuelve a publicar sola en uno o dos minutos. No hace falta activar GitHub Pages: tener la misma web en dos direcciones solo confunde a Google.

## Añadir un concierto

En `index.html`, busca la sección `Conciertos` y copia un bloque `<li class="gig" …>` en cualquiera de sus dos listas. Cambia:

- `data-date` (formato `AAAA-MM-DD`) y la fecha visible dentro de `<time>`.
- `data-venue` y `data-city`, y la sala y la ciudad que se ven.
- El cartel: guárdalo en `img/` (por ejemplo `img/cartel-sala.webp` o `.jpg`, vertical, unos 1000 px de ancho) y cambia el `href` (cartel grande) y el `src` (miniatura; puede ser el mismo archivo o una copia de unos 500 px) del enlace `class="poster"`, y su texto alternativo. Al pulsarlo se abre en grande. Si no hay cartel, borra ese enlace.
- `data-tickets` y el `href` del botón **Entradas** (si aún no hay entradas, borra el botón y deja `data-tickets=""`).

No hace falta ordenarlos: la página pone los futuros en **Próximos conciertos** (en filas, del más cercano al más lejano; el bloque solo aparece si hay alguno) y, al día siguiente de cada concierto, lo pasa a **Anteriores** (en cuadrícula de carteles) sin el botón de entradas. El próximo concierto aparece también en el cierre ("Nos vemos en directo"). Un bloque sin conciertos se oculta.

Para Google, añade también el concierto en la lista `"event"` del bloque `application/ld+json` del `<head>`: copia uno de los que hay y cambia, con los datos del cartel:

- `name` y `description`: quién toca y dónde (por ejemplo "Concierto de A-49 y Otra Banda en Sala X, Sevilla.").
- `image`: la dirección completa del cartel (`https://a49epk.vercel.app/img/cartel-….webp`).
- `startDate` y `doorTime`: fecha y hora de puertas, con la zona horaria de España: `+01:00` en invierno y `+02:00` en verano (de finales de marzo a finales de octubre). Por ejemplo `2027-01-15T21:00+01:00`.
- `endDate`: el mismo día, sin hora (`2027-01-15`).
- `location` y `organizer`: la sala.
- `performer`: deja la primera línea (A-49) y añade las otras bandas del cartel.
- `offers`: precios de entrada online y en taquilla; en la online, el enlace de venta en `url`. Cuando el concierto haya pasado, borra su `offers`.

Google solo destaca en los resultados los conciertos futuros, así que merece la pena rellenarlo bien antes de cada uno.

## Cambiar una foto o una fuente

- Fotos (`img/`): el navegador las vuelve a comprobar en cada visita, así que puedes sustituir un archivo con el mismo nombre.
- Fuentes (`fonts/`): se guardan un año en el navegador. Si alguna vez cambias una, ponle otro nombre al archivo y actualízalo en el `@font-face` de `index.html`.

## Correo

El correo no va escrito en el HTML ni en el bloque `application/ld+json` (la otra banda A-49 usa @a49rockband en redes y Google podría mezclarlas): el botón **Ver correo** lo muestra al pulsarlo. Si un día hay un correo que no contenga "a49rockband", se puede volver a poner como enlace normal y en el `"email"` del bloque de Google.

## Dominio propio (opcional)

1. Compra el dominio (por ejemplo `a49banda.com`) y añádelo en Vercel: **Project → Settings → Domains**. Vercel te dice qué registros DNS poner en tu proveedor y activa HTTPS solo.
2. Cambia en el `<head>` de `index.html` las direcciones `https://a49epk.vercel.app/` (canonical, `og:url`, `og:image` y el bloque `application/ld+json`) por la nueva, y también en `sitemap.xml` y `robots.txt`.
3. En Google Search Console, añade el dominio nuevo y vuelve a enviar el sitemap.
