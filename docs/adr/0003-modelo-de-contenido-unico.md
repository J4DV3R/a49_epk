# ADR 0003 · Modelo de contenido único y nombres finales

- **Estado**: aceptada (JP, revisión de WP2, 2026-12-09).
- **Contexto**:
  - **Esquemas en paralelo**: WP2 (B) y WP3 (C) se hicieron a la vez en la oleada 1 y cada uno definió el contenido:
    - B escribió esquemas Zod a mano en `src/core/content/schemas.ts` para validar las semillas;
    - C escribió las tablas Drizzle con sus bases `drizzle-zod` en `src/core/db/zod.ts`.
  - **Nombres que no coinciden**:
    - `order` / `sort_order`;
    - `portrait_id` / `photo_id`;
    - `starts_at` (fecha o fecha y hora) / `date` + `starts_at`;
    - `variants[]` / `path` + `width` + `height`;
    - valores de `event_status` (`EventScheduled` / `scheduled`).
  - **Consecuencia**: el `db:seed` de C valida en modo estricto, así que rechazaría las semillas de B.
- **Relación con otros ADR**: aplica ADR-0002 R-06 (las tablas de Drizzle son la fuente).

## Decisión

### 1. Una sola fuente: las tablas de Drizzle
- **Fuente**: el modelo de datos sale de `src/core/db/schema/*.ts` (C). Los nombres de columna son los nombres de campo en todo el código: semillas, esquemas, formularios y JSON-LD.
- **Esquemas Zod**: la Zod base sale de `src/core/db/zod.ts` (`*Base.select` / `insert` / `update`). Nadie vuelve a declarar a mano las columnas.
- **Esquemas de los módulos**: cada `schema.ts` de módulo refina su base con `extend`, `refine` o límites, y solo con eso.

### 2. Nombres finales

| Entidad | Nombres finales (columna = campo) | Sustituye a (WP2) |
|---|---|---|
| Orden manual | `sort_order` (members, sections, press, galleries, epk_assets); `position` en `gallery_items` | `order` |
| Foto de un miembro | `members.photo_id` | `portrait_id` |
| Fecha de un concierto | `date` (día en Europe/Madrid, `AAAA-MM-DD`, obligatorio), `starts_at` (instante; `null` si no se conoce la hora de inicio), `doors_at` (instante), `ends_at` (instante o `null`) | `starts_at` como fecha o fecha y hora; `ends_at` como fecha |
| JSON-LD del concierto | `startDate = starts_at ?? date`; `endDate = ends_at ?? date`; `doorTime = doors_at`. Nunca la hora de puertas como `startDate`. | — |
| Estado del evento | `scheduled` \| `cancelled` \| `postponed` \| `rescheduled` \| `moved_online`; el builder lo traduce a `https://schema.org/Event…` | `EventScheduled`… |
| Estado de publicación | `draft` \| `published` | igual |
| Imagen | Una fila de `media` por imagen: `kind`, `path` (la imagen original o la variante más grande), `width`, `height`, `content_type`, `alt` `{es, en}`, `credit` (texto, no localizado), `bw_filter` | `variants[]` con `src`; `credit` localizado |
| Variantes ya generadas | Columna nueva `media.variants` (JSONB, nula): `[{ path, width, height }]` de menor a mayor ancho. Solo para las imágenes de `public/img/`, que ya existen en varios tamaños y deben servirse igual en el Hito 1. Si es nula, `<Picture>` genera las variantes en el build (ADR-0002 §1.2). | `variants[].src` → `variants[].path` |
| Prensa | `outlet`, `title`, `subtitle`, `author`, `published_on`, `url`, `quote` `{es, en}`, `concert_id`, `sort_order` | — |

### 3. Valores enumerados en un solo sitio
- **Dónde**: los valores de `event_status`, de publicación y de `media.kind` se definen una vez en `src/core/domain/enums.ts` (de B), como constantes sin dependencias.
- **Quién los usa**:
  - los `pgEnum` de C (por ruta relativa, porque drizzle-kit carga el esquema fuera de Astro);
  - `domain/visibility.ts` y `domain/concertStatus.ts`.
- **Qué desaparece**: las listas duplicadas `EVENT_STATUSES`, `PUBLICATION_STATUSES` y `CONTENT_STATUSES`.

### 4. Reparto en el tiempo
- **WP2, ahora**:
  - renombra los campos de `schemas.ts` y de `seeds/*.json` a los nombres finales;
  - crea `domain/enums.ts`;
  - adapta `home.ts` y `media.ts`.
  - `schemas.ts` sigue siendo provisional (hasta que WP3 esté en `develop`), pero ya con los nombres finales.
- **WP3, en su corrección**:
  - añade `media.variants` y su migración;
  - importa los enums de `domain/enums.ts`;
  - comprueba con `db:seed` que las semillas de WP2 cargan sin errores.
- **Orden de integración**: primero WP2 y después WP3. C hace merge de `develop` en su rama y adapta los imports antes de integrar.
- **WP6, sin duplicar**:
  - borra `src/core/content/schemas.ts`;
  - cada módulo define su `schema.ts` refinando la base;
  - `sections` (lo usan miembros y contacto) se refina en `src/core/content/sections.ts`, y `media` en `src/core/content/media.ts`;
  - `ContentService` se queda solo con `list` y `get` genéricos: los accesos con tipo (`members()`, `concerts()`…) pasan a cada módulo;
  - el JSON-LD de `src/core/seo/home.ts` se reparte entre los `jsonld.ts` de los módulos;
  - un test comprueba que cada semilla valida con la base `insert` de su tabla.

### 5. Textos en inglés en el test de aprobación
- **Regla**: un texto en `en` solo vale si aparece literal en la sección de textos en inglés de la banda de `docs/fuentes.md`, con su fuente (banda o usuario).
- **Lo que no vale**:
  - una fila de `docs/textos-pendientes.md`: esas filas son propuestas en español y nunca aprueban inglés;
  - coincidir con un literal en español.
- **Nombres propios**: los que no cambian de idioma (Instagram, Linktree) viven en `site.ts`, no en los `i18n.json`.

## Consecuencias
- Hay un único nombre por campo desde las semillas hasta el JSON-LD, y las semillas cargan en la BD sin traducciones.
- WP2 y WP3 tienen una corrección pequeña cada uno, y su integración tiene orden.
- La columna `media.variants` solo existe para conservar las imágenes actuales sin volver a codificarlas (no se cambian fotos). Las nuevas subidas no la usan.
