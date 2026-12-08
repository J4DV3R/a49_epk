import type { ImageVariant, Media } from './schemas';

/** Variante más grande de una imagen (la del JSON-LD y la del visor). */
export function largestVariant(media: Media): ImageVariant {
  const last = media.variants.at(-1);
  if (!last) throw new Error(`La imagen "${media.id}" no tiene variantes`);
  return last;
}

/** Atributo `srcset` de una imagen: `"/img/a-800.webp 800w, /img/a-1400.webp 1400w"`. */
export function srcset(media: Media): string {
  return media.variants.map((v) => `${v.src} ${v.width}w`).join(', ');
}
