import { closeOnBackdrop, supportsModal } from './dialog';

/** Enlaces que se abren en el visor: `<a href="imagen-grande" data-lightbox>` con su miniatura. */
export const LIGHTBOX_TRIGGER = 'a[data-lightbox]';

/** Posición a la que se pasa desde `index` con un paso `delta`, dando la vuelta al llegar al final. */
export function stepIndex(index: number, delta: number, length: number): number {
  if (length <= 0) return 0;
  return (((index + delta) % length) + length) % length;
}

/**
 * Visor de imágenes (carteles y galerías). Abre en un `<dialog>` modal la imagen del enlace, con
 * el alt de la miniatura. Sin soporte de `<dialog>`, el enlace abre la imagen.
 * - `data-lightbox-label` cambia el nombre accesible del visor (por defecto, el del diálogo).
 * - `data-lightbox="grupo"` agrupa las fotos de una galería: el visor enseña Anterior y
 *   Siguiente (también con las flechas del teclado) para recorrerlas sin cerrarlo.
 */
export function initLightbox(dialog: HTMLDialogElement | null, root: ParentNode = document): void {
  if (!supportsModal(dialog)) return;
  const image = document.createElement('img');
  dialog.insertBefore(image, dialog.firstChild);
  const defaultLabel = dialog.getAttribute('aria-label') ?? '';
  const prev = dialog.querySelector<HTMLButtonElement>('[data-prev]');
  const next = dialog.querySelector<HTMLButtonElement>('[data-next]');
  const triggers = [...root.querySelectorAll<HTMLAnchorElement>(LIGHTBOX_TRIGGER)];
  let group: HTMLAnchorElement[] = [];
  let index = 0;

  const show = (trigger: HTMLAnchorElement) => {
    image.src = trigger.href;
    image.alt = trigger.querySelector('img')?.alt ?? '';
    dialog.setAttribute('aria-label', trigger.dataset.lightboxLabel ?? defaultLabel);
  };
  const move = (delta: number) => {
    if (group.length < 2) return;
    index = stepIndex(index, delta, group.length);
    const trigger = group[index];
    if (trigger) show(trigger);
  };

  for (const trigger of triggers) {
    trigger.addEventListener('click', (event) => {
      event.preventDefault();
      const name = trigger.dataset.lightbox;
      group = name ? triggers.filter((t) => t.dataset.lightbox === name) : [trigger];
      index = Math.max(0, group.indexOf(trigger));
      const browsable = group.length > 1;
      if (prev) prev.hidden = !browsable;
      if (next) next.hidden = !browsable;
      show(trigger);
      dialog.showModal();
    });
  }
  prev?.addEventListener('click', () => move(-1));
  next?.addEventListener('click', () => move(1));
  dialog.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowLeft') move(-1);
    else if (event.key === 'ArrowRight') move(1);
  });
  dialog.querySelector('[data-close]')?.addEventListener('click', () => dialog.close());
  closeOnBackdrop(dialog);
}
