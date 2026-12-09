/**
 * ¿Pide el usuario menos movimiento? Se lee una vez al cargar, como en main:index.html.
 * Sin movimiento no se giran los rayos ni hay zoom de portada ni parallax; el CSS hace el resto.
 */
export function prefersReducedMotion(): boolean {
  return (
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

/** Desplazamiento suave salvo que se pida menos movimiento. */
export function scrollBehavior(): ScrollBehavior {
  return prefersReducedMotion() ? 'auto' : 'smooth';
}
