import { decodeMail } from './mail-codec';

/** Botones "Ver correo": `<button data-mail="…">` con la dirección codificada. */
export const MAIL_TRIGGER = 'button[data-mail]';

/**
 * Al pulsar, el botón se sustituye por un enlace `mailto:` con la dirección, con el mismo `id`,
 * y el foco pasa al enlace (main:index.html).
 */
export function revealMail(button: HTMLButtonElement): HTMLAnchorElement {
  const address = decodeMail(button.dataset.mail ?? '');
  const link = document.createElement('a');
  if (button.id) link.id = button.id;
  link.href = `mailto:${address}`;
  link.textContent = address;
  button.replaceWith(link);
  link.focus();
  return link;
}

export function initMail(root: ParentNode = document): void {
  for (const button of root.querySelectorAll<HTMLButtonElement>(MAIL_TRIGGER)) {
    button.addEventListener('click', () => revealMail(button), { once: true });
  }
}
