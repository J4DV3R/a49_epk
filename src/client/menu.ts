import { supportsModal } from './dialog';

/**
 * Menú a pantalla completa en un `<dialog>` modal: el foco queda dentro, Escape lo cierra y el
 * foco vuelve al botón. Al elegir una entrada se cierra y el enlace sigue su curso (ancla en el
 * Hito 1, página en el MVP). El botón expone el estado con `aria-expanded`: `true` al abrir y
 * `false` en cualquier cierre (botón, Escape o enlace), que siempre pasa por el evento `close`.
 * `fallback` es el enlace al pie que hace de menú sin JS: se quita al activar el botón (si el
 * navegador no admite el diálogo modal, se queda).
 */
export function initMenu(
  toggle: HTMLElement | null,
  dialog: HTMLDialogElement | null,
  fallback: HTMLElement | null = null,
): void {
  if (!toggle || !supportsModal(dialog)) return;
  fallback?.remove();
  toggle.hidden = false;
  toggle.setAttribute('aria-expanded', 'false');
  toggle.addEventListener('click', () => {
    dialog.showModal();
    toggle.setAttribute('aria-expanded', 'true');
  });
  dialog.addEventListener('close', () => toggle.setAttribute('aria-expanded', 'false'));
  dialog.querySelector('[data-close]')?.addEventListener('click', () => dialog.close());
  for (const link of dialog.querySelectorAll('a[href]')) {
    link.addEventListener('click', () => dialog.close());
  }
}
