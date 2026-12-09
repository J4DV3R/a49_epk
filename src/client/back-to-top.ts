import { HERO_SELECTOR } from './hero';
import { scrollBehavior } from './motion';
import { onFrame } from './scroll';

/** Alto que se supone a la portada si la página no tiene. */
const FALLBACK_HERO = 600;

/** El botón aparece al pasar el 70 % de la portada. */
export function showBackToTop(y: number, heroHeight: number): boolean {
  return y > (heroHeight || FALLBACK_HERO) * 0.7;
}

export function initBackToTop(button: HTMLElement | null): void {
  if (!button) return;
  const hero = document.querySelector<HTMLElement>(HERO_SELECTOR);
  button.addEventListener('click', () => window.scrollTo({ top: 0, behavior: scrollBehavior() }));
  onFrame(({ y }) => button.classList.toggle('show', showBackToTop(y, hero?.offsetHeight ?? 0)));
}
