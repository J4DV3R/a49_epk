import { supportsModal } from './dialog';

/**
 * Menú a pantalla completa en un `<dialog>` modal: el foco queda dentro, Escape lo cierra y el
 * foco vuelve al botón. Al elegir una entrada se cierra y el enlace sigue su curso (ancla en el
 * Hito 1, página en el MVP).
 */
export function initMenu(toggle: HTMLElement | null, dialog: HTMLDialogElement | null): void {
  if (!toggle || !supportsModal(dialog)) return;
  toggle.hidden = false;
  toggle.addEventListener('click', () => dialog.showModal());
  dialog.querySelector('[data-close]')?.addEventListener('click', () => dialog.close());
  for (const link of dialog.querySelectorAll('a[href]')) {
    link.addEventListener('click', () => dialog.close());
  }
}
