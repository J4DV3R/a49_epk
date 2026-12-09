/**
 * Un único IntersectionObserver para toda la página (patrón Observer): cada módulo se suscribe
 * con `watch(elemento, manejador)` y el observador reparte las entradas. Opciones de
 * main:index.html.
 */
export const VIEWPORT_OPTIONS: IntersectionObserverInit = {
  threshold: [0, 0.12, 0.3],
  rootMargin: '0px 0px -4% 0px',
};

export type ViewportHandler = (entry: IntersectionObserverEntry) => void;

const handlers = new WeakMap<Element, ViewportHandler[]>();
let observer: IntersectionObserver | undefined;

export function supportsViewport(): boolean {
  return typeof window !== 'undefined' && 'IntersectionObserver' in window;
}

function shared(): IntersectionObserver {
  observer ??= new IntersectionObserver((entries) => {
    for (const entry of entries) {
      for (const handler of handlers.get(entry.target) ?? []) handler(entry);
    }
  }, VIEWPORT_OPTIONS);
  return observer;
}

/** Avisa de cada cambio de visibilidad del elemento. Devuelve false si no hay soporte. */
export function watch(element: Element, handler: ViewportHandler): boolean {
  if (!supportsViewport()) return false;
  const list = handlers.get(element);
  if (list) list.push(handler);
  else handlers.set(element, [handler]);
  shared().observe(element);
  return true;
}

/** Deja de observar el elemento (todos sus manejadores). */
export function unwatch(element: Element): void {
  handlers.delete(element);
  observer?.unobserve(element);
}
