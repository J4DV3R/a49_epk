import { closeOnBackdrop, supportsModal } from './dialog';

/** Enlaces que se abren en el visor: `<a href="imagen-grande" data-lightbox>` con su miniatura. */
export const LIGHTBOX_TRIGGER = 'a[data-lightbox]';

/**
 * Visor de imágenes (carteles; galerías más adelante). Abre en un `<dialog>` modal la imagen
 * del enlace, con el alt de la miniatura. Sin soporte de `<dialog>`, el enlace abre la imagen.
 * `data-lightbox-label` cambia el nombre accesible del visor (por defecto, el del diálogo).
 */
export function initLightbox(dialog: HTMLDialogElement | null, root: ParentNode = document): void {
  if (!supportsModal(dialog)) return;
  const image = document.createElement('img');
  dialog.insertBefore(image, dialog.firstChild);
  const defaultLabel = dialog.getAttribute('aria-label') ?? '';

  for (const trigger of root.querySelectorAll<HTMLAnchorElement>(LIGHTBOX_TRIGGER)) {
    trigger.addEventListener('click', (event) => {
      event.preventDefault();
      image.src = trigger.href;
      image.alt = trigger.querySelector('img')?.alt ?? '';
      dialog.setAttribute('aria-label', trigger.dataset.lightboxLabel ?? defaultLabel);
      dialog.showModal();
    });
  }
  dialog.querySelector('[data-close]')?.addEventListener('click', () => dialog.close());
  closeOnBackdrop(dialog);
}
