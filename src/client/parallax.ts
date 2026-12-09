import { prefersReducedMotion } from './motion';
import { centerOffset, onFrame } from './scroll';

/**
 * Efectos ligados al scroll que solo mueven con `transform` (main:index.html):
 * - rayos: giran con el scroll (`--s` en la raíz);
 * - parallax: `[data-parallax]` se desplaza según la distancia de su centro al de la ventana.
 *   El valor del atributo es el factor; la variable, `--py` (o la de `data-parallax-var`).
 * Sin movimiento no se ejecuta nada. Cada uno se activa una sola vez por página aunque lo pidan
 * varios componentes.
 */
let raysStarted = false;
let parallaxStarted = false;

export function initRays(): void {
  if (raysStarted || prefersReducedMotion()) return;
  raysStarted = true;
  const root = document.documentElement;
  onFrame(({ y }) => root.style.setProperty('--s', String(y)));
}

export function initParallax(root: ParentNode = document): void {
  if (parallaxStarted || prefersReducedMotion()) return;
  parallaxStarted = true;
  const items = [...root.querySelectorAll<HTMLElement>('[data-parallax]')].map((element) => ({
    element,
    factor: Number(element.dataset.parallax) || 0,
    variable: element.dataset.parallaxVar ?? '--py',
  }));
  if (items.length === 0) return;
  onFrame(({ viewport }) => {
    for (const { element, factor, variable } of items) {
      const offset = centerOffset(element.getBoundingClientRect(), viewport, factor);
      element.style.setProperty(variable, String(offset));
    }
  });
}
