import { describe, expect, it } from 'vitest';
import { initMenu } from './menu';

/** Objeto mínimo con atributos y eventos. */
function fakeNode() {
  const listeners = new Map<string, (() => void)[]>();
  const attributes = new Map<string, string>();
  return {
    hidden: true,
    attributes,
    setAttribute: (name: string, value: string) => attributes.set(name, value),
    addEventListener: (type: string, listener: () => void) =>
      listeners.set(type, [...(listeners.get(type) ?? []), listener]),
    fire: (type: string) => listeners.get(type)?.forEach((listener) => listener()),
  };
}

/** `<dialog>` falso: `close()` lanza el evento `close`, como el navegador (también con Escape). */
function fakeDialog() {
  const node = fakeNode();
  const close = fakeNode();
  const links = [fakeNode(), fakeNode()];
  const dialog = {
    ...node,
    open: false,
    showModal: () => (dialog.open = true),
    close: () => {
      dialog.open = false;
      node.fire('close');
    },
    querySelector: () => close,
    querySelectorAll: () => links,
  };
  return { dialog, close, links };
}

function setup() {
  const toggle = fakeNode();
  const { dialog, close, links } = fakeDialog();
  initMenu(toggle as unknown as HTMLElement, dialog as unknown as HTMLDialogElement);
  return { toggle, dialog, close, links, expanded: () => toggle.attributes.get('aria-expanded') };
}

describe('initMenu()', () => {
  it('muestra el botón y empieza cerrado', () => {
    const { toggle, expanded } = setup();
    expect(toggle.hidden).toBe(false);
    expect(expanded()).toBe('false');
  });

  it('quita el enlace al pie que hace de menú sin JS', () => {
    let removed = false;
    const fallback = { remove: () => (removed = true) };
    const { dialog } = fakeDialog();
    initMenu(
      fakeNode() as unknown as HTMLElement,
      dialog as unknown as HTMLDialogElement,
      fallback as unknown as HTMLElement,
    );
    expect(removed).toBe(true);
  });

  it('sin diálogo modal deja el enlace al pie', () => {
    let removed = false;
    const fallback = { remove: () => (removed = true) };
    initMenu(fakeNode() as unknown as HTMLElement, null, fallback as unknown as HTMLElement);
    expect(removed).toBe(false);
  });

  it('aria-expanded sigue al diálogo al abrir y en cada forma de cerrar', () => {
    const { toggle, dialog, close, links, expanded } = setup();
    const open = () => {
      toggle.fire('click');
      expect(dialog.open).toBe(true);
      expect(expanded()).toBe('true');
    };

    open();
    close.fire('click'); // botón de cerrar
    expect(expanded()).toBe('false');

    open();
    dialog.close(); // Escape: el navegador cierra el diálogo y lanza `close`
    expect(expanded()).toBe('false');

    open();
    links[1]?.fire('click'); // elegir una entrada
    expect(dialog.open).toBe(false);
    expect(expanded()).toBe('false');
  });

  it('sin <dialog> modal no hace nada y el botón sigue oculto', () => {
    const toggle = fakeNode();
    initMenu(toggle as unknown as HTMLElement, null);
    expect(toggle.hidden).toBe(true);
    expect(toggle.attributes.size).toBe(0);
  });
});
