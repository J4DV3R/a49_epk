import { prefersReducedMotion } from './motion';
import { watch } from './viewport';

/** Elementos que se revelan: `.reveal` (sube y aparece) y `.clip` (barrido). */
export const REVEAL_SELECTOR = '.reveal, .clip';

/** Parte visible a partir de la cual un elemento cuenta como dentro. */
export const REVEAL_RATIO = 0.12;

export type RevealState = 'in' | 'above' | 'below';

/**
 * Revelado en ambos sentidos (main:index.html): entra al aparecer y se oculta al salir de
 * pantalla; si sale por arriba queda desplazado hacia arriba para volver a entrar desde ahí.
 * Entre el 0 y el 12 % visible no cambia nada (`null`), para no parpadear en el borde.
 */
export function revealState(
  entry: Pick<IntersectionObserverEntry, 'intersectionRatio' | 'isIntersecting'> & {
    boundingClientRect: Pick<DOMRectReadOnly, 'top'>;
  },
): RevealState | null {
  if (entry.intersectionRatio >= REVEAL_RATIO) return 'in';
  if (!entry.isIntersecting) return entry.boundingClientRect.top < 0 ? 'above' : 'below';
  return null;
}

export function applyRevealState(element: Element, state: RevealState | null): void {
  if (state === null) return;
  element.classList.toggle('in', state === 'in');
  element.classList.toggle('above', state === 'above');
}

/** Activa el revelado de la página. Sin IntersectionObserver o sin movimiento, todo visible. */
export function initReveal(root: ParentNode = document): void {
  const elements = root.querySelectorAll(REVEAL_SELECTOR);
  const animate = !prefersReducedMotion();
  for (const element of elements) {
    const observed =
      animate && watch(element, (entry) => applyRevealState(element, revealState(entry)));
    if (!observed) element.classList.add('in');
  }
}
