import { experimental_AstroContainer as AstroContainer } from 'astro/container';
import { beforeAll, describe, expect, it } from 'vitest';
import Menu from './Menu.astro';

/**
 * QA de WP1. Los tests marcados «defecto» fallan a propósito hasta que se corrija el fallo
 * que describen; el resto fija comportamientos comprobados en la revisión.
 */
let container: AstroContainer;

beforeAll(async () => {
  container = await AstroContainer.create();
});

const entries = [
  { href: '#banda', label: 'La banda' },
  { href: '#conciertos', label: 'Conciertos' },
];

describe('QA WP1 · <Menu>', () => {
  it('el botón abre un diálogo y empieza oculto hasta que hay JS', async () => {
    const html = await container.renderToString(Menu, { props: { entries } });
    const toggle = html.match(/<button[^>]*id="menu-toggle"[^>]*>/)?.[0] ?? '';
    expect(toggle).toContain('aria-haspopup="dialog"');
    expect(toggle).toContain('aria-controls="menu"');
    expect(toggle).toMatch(/\shidden(\s|>|=)/);
  });

  it('defecto: el botón del menú no expone su estado con aria-expanded', async () => {
    // Pedido en la revisión de WP1: con el menú cerrado, aria-expanded="false"; al abrirlo,
    // "true" (lo cambia src/client/menu.ts al abrir y al cerrar el <dialog>).
    const html = await container.renderToString(Menu, { props: { entries } });
    const toggle = html.match(/<button[^>]*id="menu-toggle"[^>]*>/)?.[0] ?? '';
    expect(toggle).toContain('aria-expanded="false"');
  });
});
