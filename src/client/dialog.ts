/** ¿Admite el navegador `<dialog>` modal? Sin soporte, los enlaces siguen funcionando solos. */
export function supportsModal(dialog: HTMLDialogElement | null): dialog is HTMLDialogElement {
  return dialog !== null && typeof dialog.showModal === 'function';
}

/** Cierra el diálogo al pulsar fuera de su contenido (en el fondo). */
export function closeOnBackdrop(dialog: HTMLDialogElement): void {
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) dialog.close();
  });
}
