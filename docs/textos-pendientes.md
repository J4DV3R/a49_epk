# Textos nuevos pendientes de aprobación

Textos que no están en el dossier ni en la web actual (`docs/fuentes.md`) y que el MVP necesita: formularios, consentimientos, correos, panel, legales y 404. Los redacta Claude y los aprueba el usuario (ADR-0002 §1.3).

## Reglas
- Cada WP escribe **solo en su sección**, para evitar conflictos entre ramas en paralelo.
- Una fila por clave i18n. El texto propuesto puede estar ya en el `i18n.json` mientras se desarrolla.
- **Estado**:
  - `pendiente`: propuesto, sin revisar;
  - `aprobado USR AAAA-MM-DD`: lo aprobó el usuario; solo lo escribe el orquestador;
  - `rechazado`: se retira la clave o se propone otro texto en una fila nueva.
- Si el usuario cambia el texto, se sustituye en la fila y en el `i18n.json`, y el estado pasa a `aprobado` con su fecha.
- El test de aprobación de `src/core/i18n/` (WP2) falla al integrar en `main` (`RELEASE=1`) si alguna clave en uso no está aprobada aquí y no tiene fuente en `docs/fuentes.md`.
- Los textos en inglés no se proponen: los escribe la banda.

Formato de cada sección:

| Clave i18n | Archivo | Texto propuesto (ES) | Uso | Estado |
|---|---|---|---|---|

## WP1 · UI y cliente

| Clave i18n | Archivo | Texto propuesto (ES) | Uso | Estado |
|---|---|---|---|---|
| `ui.skip` | `src/ui/i18n.json` | Saltar al contenido | Enlace de salto al contenido principal, visible solo al recibir el foco con el teclado (`SkipLink`) | aprobado USR 2026-12-09 |
| `ui.menu.label` | `src/ui/i18n.json` | Menú | Nombre accesible del botón que abre el menú a pantalla completa (`Menu`) | aprobado USR 2026-12-09 |
| `ui.copy.action` | `src/ui/i18n.json` | Copiar | Botón de copiar al portapapeles (bio del EPK, `CopyButton`) | aprobado USR 2026-12-09 |
| `ui.copy.done` | `src/ui/i18n.json` | Copiado | Confirmación tras copiar, anunciada a los lectores de pantalla (`CopyButton`) | aprobado USR 2026-12-09 |

## WP4 · Cuentas y seguridad

| Clave i18n | Archivo | Texto propuesto (ES) | Uso | Estado |
|---|---|---|---|---|

## WP5 · Portada de una página

| Clave i18n | Archivo | Texto propuesto (ES) | Uso | Estado |
|---|---|---|---|---|
| `ui.notFound.title` | `src/ui/i18n.json` | Página no encontrada | Título de la página de error 404 (`404.astro`) | aprobado USR 2026-12-09 |
| `ui.notFound.body` | `src/ui/i18n.json` | La página que buscas no existe o ha cambiado de dirección. | Mensaje explicativo de la página de error 404 (`404.astro`) | aprobado USR 2026-12-09 |
| `ui.notFound.back` | `src/ui/i18n.json` | Volver al inicio | Botón de regreso a la portada en la página 404 (`404.astro`) | aprobado USR 2026-12-09 |

## WP7 · Panel

| Clave i18n | Archivo | Texto propuesto (ES) | Uso | Estado |
|---|---|---|---|---|

## WP8 · Formularios, newsletter y correos

| Clave i18n | Archivo | Texto propuesto (ES) | Uso | Estado |
|---|---|---|---|---|

## WP9 · EPK, galerías y noticias

| Clave i18n | Archivo | Texto propuesto (ES) | Uso | Estado |
|---|---|---|---|---|

## WP11 · Legal

| Clave i18n | Archivo | Texto propuesto (ES) | Uso | Estado |
|---|---|---|---|---|

## WP13 · Reparto en páginas

| Clave i18n | Archivo | Texto propuesto (ES) | Uso | Estado |
|---|---|---|---|---|
