import { prefersReducedMotion } from './motion';
import { onFrame } from './scroll';

/** Selector de la portada: la usan el zoom del logo y el umbral de "volver arriba". */
export const HERO_SELECTOR = '[data-hero]';

/** Parte de la portada ya recorrida, de 0 a 1 (zoom y desvanecido del logo, `--hp`). */
export function heroProgress(y: number, heroHeight: number): number {
  return Math.min(1, y / (heroHeight || 1));
}

/** Zoom y desvanecido del logo al bajar. Sin movimiento, el logo se queda quieto. */
export function initHero(hero: HTMLElement | null): void {
  if (!hero || prefersReducedMotion()) return;
  onFrame(({ y }) => hero.style.setProperty('--hp', String(heroProgress(y, hero.offsetHeight))));
}
