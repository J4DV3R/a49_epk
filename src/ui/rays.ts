/**
 * Círculo de rayos de main:index.html (símbolo `#rayos`): 90 rayos cada 4°, del radio 58 al 98,
 * centrados en una caja de 200 × 200, con las coordenadas redondeadas a un decimal.
 * Se genera aquí en lugar de copiar las 90 líneas; el test lo compara con el original.
 */
export const RAYS_VIEWBOX = '0 0 200 200';

const CENTER = 100;
const INNER = 58;
const OUTER = 98;
const COUNT = 90;

export type RaySegment = readonly [x1: string, y1: string, x2: string, y2: string];

export function raySegments(): RaySegment[] {
  return Array.from({ length: COUNT }, (_, i) => {
    const angle = (i * (360 / COUNT) * Math.PI) / 180;
    const at = (radius: number, axis: (a: number) => number) =>
      (CENTER + radius * axis(angle)).toFixed(1);
    return [at(INNER, Math.cos), at(INNER, Math.sin), at(OUTER, Math.cos), at(OUTER, Math.sin)];
  });
}

/** Los rayos como un único trazado SVG (`d`), con la misma geometría que las líneas originales. */
export function raysPath(): string {
  return raySegments()
    .map(([x1, y1, x2, y2]) => `M${x1} ${y1}L${x2} ${y2}`)
    .join('');
}
