/**
 * Un único bucle de scroll para toda la página: un listener pasivo de `scroll` y otro de
 * `resize`, agrupados en un `requestAnimationFrame`. Cada efecto (progreso, volver arriba,
 * rayos, portada, parallax, raya activa) se suscribe con `onFrame()`.
 */
export interface ScrollMetrics {
  /** Desplazamiento vertical (`scrollY`). */
  y: number;
  /** Alto de la ventana (`innerHeight`). */
  viewport: number;
  /** Alto total del documento (`scrollHeight`). */
  height: number;
}

export type FrameEffect = (metrics: ScrollMetrics) => void;

const effects = new Set<FrameEffect>();
let scheduled = false;
let listening = false;

function measure(): ScrollMetrics {
  return {
    y: window.scrollY || 0,
    viewport: window.innerHeight,
    height: document.documentElement.scrollHeight,
  };
}

function run(): void {
  scheduled = false;
  const metrics = measure();
  for (const effect of effects) effect(metrics);
}

function schedule(): void {
  if (scheduled) return;
  scheduled = true;
  requestAnimationFrame(run);
}

/** Ejecuta el efecto en el próximo fotograma y después de cada scroll o cambio de tamaño. */
export function onFrame(effect: FrameEffect): void {
  effects.add(effect);
  if (!listening) {
    listening = true;
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
  }
  schedule();
}

/** Limita un valor a un intervalo. */
export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

/** Parte recorrida de la página, de 0 a 1 (barra de progreso). */
export function scrollProgress({ y, viewport, height }: ScrollMetrics): number {
  const max = height - viewport;
  return max > 0 ? Math.min(1, y / max) : 0;
}

/**
 * Desplazamiento de parallax de un elemento: proporcional a la distancia entre su centro y el
 * centro de la ventana, en sentido contrario y limitado a ±`limit` px.
 */
export function centerOffset(
  rect: Pick<DOMRectReadOnly, 'top' | 'height'>,
  viewport: number,
  factor: number,
  limit = 40,
): number {
  const distance = rect.top + rect.height / 2 - viewport / 2;
  return clamp(distance * -factor, -limit, limit);
}
