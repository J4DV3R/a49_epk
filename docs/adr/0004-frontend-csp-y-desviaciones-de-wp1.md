# ADR 0004 · Frontend: View Transitions, CSP de estilos y desviaciones de WP1

- **Estado**: aceptada (JP, revisión de WP1, 2026-12-09).
- **Contexto**: WP1 (A) portó a `src/ui/`, `src/client/` y `src/styles/` el sistema visual de `main:index.html`. Ese trabajo dejó tres puntos que afectan a fases posteriores:
  - cómo se hacen las View Transitions con una CSP estricta (cierra la prueba de concepto de R-15, ADR-0002);
  - qué hacer con los estilos en línea;
  - qué hacer con el menú, que necesita JS.
- **Paridad**: además hay pequeñas desviaciones respecto a la web actual que conviene dejar registradas para la paridad del Hito 1 (RNF-15).

## Decisiones

### 1. View Transitions nativas entre documentos (cierra R-15)
- **Qué**: se usan las View Transitions nativas de CSS (`@view-transition { navigation: auto; }` y `view-transition-name`), no el `ClientRouter` de Astro.
- **Por qué**: el `ClientRouter` no es compatible con `security.csp`. La opción nativa no añade JS, no choca con la CSP y no rompe el IntersectionObserver ni el bucle de scroll compartidos, que se inician en cada carga de página.
- **Consecuencias**:
  - En los navegadores sin soporte, la navegación es normal: es una mejora progresiva y no se exige en las pruebas.
  - El prefetch de Astro se mantiene (su script lleva hash en la CSP).
  - Con `prefers-reduced-motion` no hay animación de transición (`motion.css`).

### 2. CSP de estilos: `style-src-attr 'unsafe-inline'`
- **El problema**: hay variables CSS en atributos `style` del HTML: `--d` (retardo del revelado) y `--bn` (filtro B/N de cada retrato, que viene del dato `media.bw_filter`).
  - Una CSP con hashes no cubre los atributos `style` salvo con `'unsafe-hashes'` y un hash por valor, algo que `security.csp` no genera.
  - Lo que el JS pone por CSSOM (`style.setProperty`: `--s`, `--hp`, `--py`, `--p`) no lo bloquea la CSP.
- **La decisión para WP11**:
  - `style-src-elem`: `'self'` + hashes (los `<style>` que emite Astro);
  - `style-src-attr`: `'unsafe-inline'`;
  - `script-src`: hashes, **sin** `'unsafe-inline'`.
- **Por qué es aceptable**:
  - RNF-05 exige la ausencia de `unsafe-inline` en los **scripts**.
  - Permitir atributos de estilo solo abre la inyección de CSS, que ya requiere una inyección de HTML previa.
  - Hoy, `vercel.json` permite `'unsafe-inline'` en todos los estilos y scripts; esta CSP es estrictamente mejor.
- **Alternativa descartada**: sustituir `--d` y `--bn` por clases. `--d` se podría hacer con una escala fija de clases, pero `--bn` viene de un dato libre por retrato. No compensa: añade un mapeo dato→clase y no mejora la seguridad de los scripts.
- **Condición**: ningún componente pone en `style` un valor que venga del usuario sin validar. `bw_filter` se valida en su esquema (WP6) con un patrón de funciones de filtro CSS permitidas.

### 3. El menú a pantalla completa necesita JS
- **Cómo es**: es un `<dialog>` modal (foco atrapado, Escape, vuelta del foco); el botón solo aparece con JS. Debe llevar `aria-expanded` (lo pidió QA).
- **Hito 1**: se acepta tal cual. La portada es una sola página, las rayas laterales son anclas normales y todo el contenido está en el HTML; sin JS no se pierde nada.
- **MVP (WP13)**: con varias páginas, el menú es la única navegación entre ellas, así que hace falta un camino sin JS. Por ejemplo:
  - el botón es un enlace a `#menu` y el `<dialog>` se muestra con `:target` cuando no hay JS;
  - o el pie lista las páginas visibles.
- **Criterio de QA en WP13**: con JS desactivado se llega a todas las páginas visibles desde cualquier página.
- Los buscadores ya ven los enlaces, porque están en el HTML del `<dialog>`.

### 4. Desviaciones menores aceptadas respecto a `main:index.html`

| Desviación | Motivo | Efecto en la paridad |
|---|---|---|
| Rayas y barra de progreso con `transform: scaleX()` en lugar de cambiar el ancho | RNF-02: animar solo `transform` y `opacity` | Ninguno visible |
| `white-space: nowrap` en `.btn` | Que "Entradas" o "Ver correo" no se partan en móvil | Revisar en las capturas a 375 px |
| `loading="lazy"` nativo en lugar de carga diferida con el IntersectionObserver | Sin JS y mejor para LCP; el observador compartido se queda para revelados | Ninguno visible |
| "Ver correo" con la dirección invertida y en base64 en `data-mail`, en lugar de trocearla en el script | La dirección no aparece escrita en el HTML ni en el JS. Un solo componente (`MailReveal`) y un solo códec | Ninguno visible; QA comprueba que el HTML no contiene la dirección ni `a49rockband` |
| Raya activa calculada en el bucle de scroll común en lugar de con el IntersectionObserver | Misma regla que `main` (40 % de la ventana, última sección al final) | Ninguno |

Estas desviaciones no necesitan otra aprobación del usuario, salvo que las capturas de paridad muestren diferencias.

## Tareas que se derivan
- **A (WP1)**: en el botón del menú, `aria-expanded` sincronizado al abrir y al cerrar el `<dialog>`. Además, quitar `ui.form.locale.*` (decisión del usuario: formularios del panel solo en español por ahora).
- **A, al integrarse WP2**: `uiText()` usa `t(key, locale, params)` del núcleo y se borra `fill()` de `src/ui/text.ts`, que duplica `interpolate()` de `src/core/i18n`.
- **B (WP2 o WP5)**: los nombres de las redes ("Instagram", "TikTok", "Linktree") son nombres propios y pasan a `site.ts` (`SocialProfile.label`). Se quitan las claves `ui.social.*`, para que la página en inglés no dependa de un texto de la banda (ADR-0003 §5).
- **WP6**: el esquema de `media.bw_filter` limita el valor a funciones de filtro CSS (`grayscale`, `brightness`, `contrast`) con números. La dirección de "Ver correo" se guarda en un solo sitio (datos del módulo `contact`), nunca en `site.ts` ni en los builders de JSON-LD.
- **WP11**: CSP según §2.
- **WP13**: navegación sin JS según §3.
