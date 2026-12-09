import { onFrame, scrollProgress } from './scroll';

/** Barra de progreso de lectura: escala horizontal según lo recorrido (`--p`). */
export function initProgress(bar: HTMLElement | null): void {
  if (!bar) return;
  onFrame((metrics) => bar.style.setProperty('--p', String(scrollProgress(metrics))));
}
