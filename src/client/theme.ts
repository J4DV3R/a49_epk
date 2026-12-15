export type Theme = 'dark' | 'light';

export const THEME_STORAGE_KEY = 'a49-theme';

/** Normaliza cualquier valor guardado al tema válido (`dark` por defecto). */
export function normalizeTheme(value: string | null | undefined): Theme {
  return value === 'light' ? 'light' : 'dark';
}

/** Alterna entre modo oscuro y modo blanco. */
export function nextTheme(current: Theme): Theme {
  return current === 'light' ? 'dark' : 'light';
}

/** Aplica el tema al documento sin usar cookies y actualiza `<meta name="theme-color">`. */
export function applyTheme(theme: Theme, doc: Document = document): void {
  if (theme === 'light') {
    doc.documentElement.dataset.theme = 'light';
  } else {
    delete doc.documentElement.dataset.theme;
  }
  const meta = doc.querySelector('meta[name="theme-color"]');
  if (meta) {
    meta.setAttribute('content', theme === 'light' ? '#ffffff' : '#000000');
  }
}

function syncButton(button: HTMLButtonElement, theme: Theme): void {
  const isLight = theme === 'light';
  const toLight = button.dataset.labelToLight ?? 'Cambiar a modo blanco';
  const toDark = button.dataset.labelToDark ?? 'Cambiar a modo oscuro';
  button.setAttribute('aria-pressed', isLight ? 'true' : 'false');
  button.setAttribute('aria-label', isLight ? toDark : toLight);
  const sun = button.querySelector<HTMLElement>('[data-icon-sun]');
  const moon = button.querySelector<HTMLElement>('[data-icon-moon]');
  if (sun) sun.hidden = isLight;
  if (moon) moon.hidden = !isLight;
}

/** Activa el selector fijo de modo blanco y guarda la preferencia en `localStorage`. */
export function initThemeToggle(button: HTMLButtonElement | null): void {
  if (!button || button.dataset.themeBound === '1') return;
  button.dataset.themeBound = '1';

  let current = normalizeTheme(document.documentElement.dataset.theme);
  syncButton(button, current);
  button.hidden = false;

  button.addEventListener('click', () => {
    current = nextTheme(current);
    applyTheme(current);
    syncButton(button, current);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, current);
    } catch {
      // Sin almacenamiento persistente en navegación privada estricta.
    }
  });
}
