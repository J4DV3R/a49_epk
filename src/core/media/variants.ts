/**
 * Variantes de imagen para `<Picture>` de Astro (ADR-0002 §1.2): las genera `sharp` en el build
 * a partir de los originales de `src/assets/media/`. En tiempo de ejecución no se usa `sharp`.
 *
 * Los anchos de cada preset siguen los de las imágenes actuales de `public/img/`
 * (`docs/fuentes.md` §6), para que las fotos nuevas pesen y se vean igual que las de hoy.
 * Uso (A y B):
 *
 *     <Picture src={img} alt={alt} {...pictureProps('wide')} />
 */
export type ImageFormat = 'avif' | 'webp' | 'jpeg' | 'png';

export interface ImageVariant {
  /** Anchos generados (px), de menor a mayor. */
  widths: readonly number[];
  /** Atributo `sizes` por defecto. */
  sizes: string;
}

export const IMAGE_FORMATS: readonly ImageFormat[] = ['avif', 'webp'];
/** Formato del `<img>` de respaldo dentro de `<picture>`. */
export const FALLBACK_FORMAT: ImageFormat = 'webp';
export const IMAGE_QUALITY = 80;

export const IMAGE_VARIANTS = {
  /** Fotos a todo el ancho (directo, grupo): 800 / 1400 / 2000. */
  wide: { widths: [800, 1400, 2000], sizes: '100vw' },
  /** Fotos de sección a media columna: 800 / 1200 / 1600. */
  section: { widths: [800, 1200, 1600], sizes: '(min-width: 1024px) 50vw, 100vw' },
  /** Retratos 4:5: 400 / 800. */
  portrait: {
    widths: [400, 800],
    sizes: '(min-width: 1024px) 16vw, (min-width: 768px) 33vw, 50vw',
  },
  /** Carteles de concierto: 500 / 1000. */
  poster: { widths: [500, 1000], sizes: '(min-width: 768px) 25vw, 50vw' },
  /** Fotos en círculo (contacto): 600 / 1100. */
  circle: { widths: [600, 1100], sizes: '(min-width: 768px) 40vw, 80vw' },
  /** Miniaturas de galería: 400 / 800 / 1200. */
  gallery: {
    widths: [400, 800, 1200],
    sizes: '(min-width: 1024px) 33vw, (min-width: 768px) 50vw, 100vw',
  },
} as const satisfies Record<string, ImageVariant>;

export type ImageVariantName = keyof typeof IMAGE_VARIANTS;

/** Props comunes de `<Picture>` para un preset. */
export function pictureProps(name: ImageVariantName) {
  const variant: ImageVariant = IMAGE_VARIANTS[name];
  return {
    widths: [...variant.widths],
    sizes: variant.sizes,
    formats: [...IMAGE_FORMATS],
    fallbackFormat: FALLBACK_FORMAT,
    quality: IMAGE_QUALITY,
  };
}
