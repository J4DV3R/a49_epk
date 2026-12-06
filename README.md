# A-49 · Web de la banda

Web estática de A-49 (HTML, CSS y JavaScript, sin dependencias ni compilación).

## Estructura

```
index.html            Página completa (estilos y scripts incluidos)
img/                  Logo, fotos de la sesión y del directo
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
- El cartel: guárdalo en `img/` (por ejemplo `img/cartel-sala.jpg`, vertical, unos 1000 px de ancho) y cambia el `href` y el `src` del enlace `class="poster"`, y su texto alternativo. Al pulsarlo se abre en grande. Si no hay cartel, borra ese enlace.
- `data-tickets` y el `href` del botón **Entradas** (si aún no hay entradas, borra el botón y deja `data-tickets=""`).

No hace falta ordenarlos: la página pone los futuros en **Próximos conciertos** (en filas, del más cercano al más lejano; el bloque solo aparece si hay alguno) y, al día siguiente de cada concierto, lo pasa a **Anteriores** (en cuadrícula de carteles) sin el botón de entradas. El próximo concierto aparece también en el cierre ("Nos vemos en directo"). Un bloque sin conciertos se oculta.

Para Google, añade también el concierto en la lista `"event"` del bloque `application/ld+json` del `<head>`.

## Dominio propio (opcional)

1. Compra el dominio (por ejemplo `a49banda.com`) y añádelo en Vercel: **Project → Settings → Domains**. Vercel te dice qué registros DNS poner en tu proveedor y activa HTTPS solo.
2. Cambia en el `<head>` de `index.html` las direcciones `https://a49epk.vercel.app/` (canonical, `og:url`, `og:image` y el bloque `application/ld+json`) por la nueva, y también en `sitemap.xml` y `robots.txt`.
3. En Google Search Console, añade el dominio nuevo y vuelve a enviar el sitemap.
