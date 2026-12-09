/** Botones de copiar: `<button data-copy="id-del-texto" data-copied="Copiado" hidden>`. */
export const COPY_TRIGGER = 'button[data-copy]';

/** Tiempo que se muestra la confirmación. */
export const COPIED_MS = 2000;

/** Texto que se copia: el visible del elemento, sin espacios sobrantes en los extremos. */
export function copyText(element: Pick<HTMLElement, 'innerText' | 'textContent'>): string {
  return (element.innerText || element.textContent || '').trim();
}

/**
 * Copiar al portapapeles (bio del EPK). El botón llega oculto y solo se muestra si el navegador
 * permite escribir en el portapapeles. La confirmación se anuncia en la región `aria-live` del
 * propio botón y vuelve al texto original pasados unos segundos.
 */
export function initCopy(root: ParentNode = document): void {
  if (!navigator.clipboard || typeof navigator.clipboard.writeText !== 'function') return;
  for (const button of root.querySelectorAll<HTMLButtonElement>(COPY_TRIGGER)) {
    const target = document.getElementById(button.dataset.copy ?? '');
    const status = button.querySelector<HTMLElement>('[data-status]');
    if (!target || !status) continue;
    const idle = status.textContent ?? '';
    let timer: ReturnType<typeof setTimeout> | undefined;
    button.hidden = false;
    button.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(copyText(target));
      } catch {
        return; // Permiso denegado: el texto sigue en la página para copiarlo a mano.
      }
      status.textContent = button.dataset.copied ?? idle;
      clearTimeout(timer);
      timer = setTimeout(() => (status.textContent = idle), COPIED_MS);
    });
  }
}
