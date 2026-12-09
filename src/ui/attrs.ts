import type { Reveal, Space } from './types';

type ClassPart = string | false | null | undefined;

/** Une clases y descarta las vacías. */
export function cx(...parts: readonly ClassPart[]): string | undefined {
  const value = parts.filter(Boolean).join(' ');
  return value === '' ? undefined : value;
}

/** Clase de espacio superior (`space-lg` → `margin-top: var(--space-lg)`). */
export function spaceClass(space: Space | undefined): string | undefined {
  return space ? `space-${space}` : undefined;
}

/** Retardo del revelado en CSS (`--d`), o nada si no hay retardo. */
export function revealDelay(reveal: Reveal | undefined): string | undefined {
  return typeof reveal === 'number' && reveal > 0 ? `--d:${reveal}s` : undefined;
}

/**
 * Atributos para revelar un elemento al entrar en pantalla (motion.css + client/reveal.ts).
 * Uso en un componente de contenido: `<p {...reveal(0.1, 'lead')}>`.
 */
export function reveal(
  delay: Reveal = true,
  className?: string,
): { class: string | undefined; style: string | undefined } {
  return { class: cx(delay !== false && 'reveal', className), style: revealDelay(delay) };
}
