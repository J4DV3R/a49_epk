import type { StaticImage } from './types';

/** Variante ya generada de una imagen estática (estructural; sin depender de schemas). */
export interface MediaVariantAsset {
  path: string;
  width: number;
  height: number;
}

/** Metadatos de una imagen para convertirla a `StaticImage` en la vista. */
export interface MediaAsset {
  path: string;
  width?: number;
  height?: number;
  variants?: readonly MediaVariantAsset[];
}

/**
 * Convierte un recurso de media en `StaticImage` para `<Picture>` / `<Photo>`.
 * Si tiene variantes, usa como `src` la de `preferredWidth` (si existe) o `asset.path`,
 * y conserva `width` y `height` principales para evitar saltos de maquetación (CLS).
 */
export function toStaticImage(asset: MediaAsset, preferredWidth?: number): StaticImage {
  if (!asset.variants || asset.variants.length === 0) {
    return {
      src: asset.path,
      width: asset.width,
      height: asset.height,
    };
  }
  const preferred =
    preferredWidth !== undefined
      ? asset.variants.find((variant) => variant.width === preferredWidth)
      : undefined;
  return {
    src: preferred?.path ?? asset.path,
    srcset: asset.variants.map((variant) => ({ src: variant.path, width: variant.width })),
    width: asset.width,
    height: asset.height,
  };
}

/** Ruta de la variante más grande (para el visor o el JSON-LD). */
export function largestPath(asset: MediaAsset): string {
  return asset.variants?.at(-1)?.path ?? asset.path;
}
