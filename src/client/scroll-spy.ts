import { onFrame, type ScrollMetrics } from './scroll';

/** La sección activa es la última cuyo inicio ya ha pasado este punto de la pantalla. */
export const SPY_LINE = 0.4;

/**
 * Índice de la sección activa (main:index.html): la última cuyo borde superior está por encima
 * del 40 % de la ventana; al llegar al final de la página, la última. `tops` es la posición de
 * cada sección respecto a la ventana (`null` si no existe).
 */
export function activeSection(
  tops: readonly (number | null)[],
  { y, viewport, height }: ScrollMetrics,
): number {
  const line = viewport * SPY_LINE;
  let index = 0;
  tops.forEach((top, i) => {
    if (top !== null && top <= line) index = i;
  });
  if (viewport + y >= height - 4) index = tops.length - 1;
  return index;
}

/**
 * Marca la raya de la sección visible (`.on` + `aria-current="location"`) en todas las
 * navegaciones con `data-spy` (rayas laterales y menú). Los enlaces apuntan a `#id`.
 * Se activa una sola vez por página aunque lo pidan varios componentes.
 */
let started = false;

export function initScrollSpy(root: ParentNode = document): void {
  if (started) return;
  started = true;
  const links = [...root.querySelectorAll<HTMLAnchorElement>('[data-spy] a[href^="#"]')];
  if (links.length === 0) return;
  // Secciones enlazadas que existen, sin repetir y en el orden del documento.
  const targets = [...new Set(links.map((a) => a.getAttribute('href') ?? ''))]
    .map((hash) => ({ hash, section: document.getElementById(hash.slice(1)) }))
    .filter((target): target is { hash: string; section: HTMLElement } => target.section !== null)
    .sort((a, b) => (a.section.compareDocumentPosition(b.section) & 2 ? 1 : -1));
  if (targets.length === 0) return;
  let current = -1;

  onFrame((metrics) => {
    const tops = targets.map(({ section }) => section.getBoundingClientRect().top);
    const index = activeSection(tops, metrics);
    if (index === current) return;
    current = index;
    const hash = targets[index]?.hash;
    for (const link of links) {
      const on = link.getAttribute('href') === hash;
      link.classList.toggle('on', on);
      if (on) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    }
  });
}
