import type { Media, MediaVariant } from './schemas';

/**
 * Archivo principal de una imagen: la variante más grande (la del JSON-LD y la del visor). Con los
 * nombres de ADR-0003 son el `path`, `width` y `height` de la propia fila.
 */
export function largestVariant(media: Media): MediaVariant {
  const { id, path, width, height } = media;
  if (width === undefined || height === undefined) {
    throw new Error(`La imagen "${id}" no tiene medidas`);
  }
  return { path, width, height };
}

/**
 * Atributo `srcset`: `"/img/a-800.webp 800w, /img/a-1400.webp 1400w"`. Sin `variants`, solo el
 * archivo principal (las variantes las generará `<Picture>` en el build, ADR-0002 §1.2).
 */
export function srcset(media: Media): string {
  const variants = media.variants ?? [largestVariant(media)];
  return variants.map((v) => `${v.path} ${v.width}w`).join(', ');
}
