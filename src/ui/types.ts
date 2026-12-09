import type { ImageMetadata } from 'astro';

/** Variante de una imagen ya optimizada que se sirve tal cual (las de `public/img/`). */
export interface ImageVariant {
  src: string;
  width: number;
}

/** Imagen de `public/` con sus variantes ya generadas (`srcset`). */
export interface StaticImage {
  /** Variante por defecto (`src` del `<img>`). */
  src: string;
  srcset?: readonly ImageVariant[];
  /** Las mismas variantes en AVIF: `<picture>` con `<source type="image/avif">` y la WebP de respaldo. */
  avifSrcset?: readonly ImageVariant[];
  width?: number;
  height?: number;
}

/**
 * Origen de una imagen: estática de `public/` (las fotos actuales, que no se cambian) o
 * importada de `src/assets/` (media del panel, que Astro optimiza en el build).
 */
export type ImageSource = StaticImage | ImageMetadata;

/** Proporciones de foto de main:index.html. `wide` es 21:9 (16:10 en móvil). */
export type Ratio = '16:9' | '3:2' | '4:3' | 'wide';

/** Espacio sobre un bloque; cada valor es un token `--space-*` de tokens.css. */
export type Space = 'sm' | 'md' | 'lg' | 'xl' | '2xl' | '3xl' | 'block';

/**
 * Revelado al entrar en pantalla: `true` sin retardo o el retardo en segundos.
 * Se omite (o `false`) para no revelar.
 */
export type Reveal = boolean | number;

/** Enlace con texto. */
export interface LinkEntry {
  href: string;
  label: string;
}

/** Entrada de menú o de rayas laterales. `current` marca la página actual (aria-current). */
export interface NavEntry extends LinkEntry {
  current?: boolean;
}

/** Enlace a la misma página en otro idioma. */
export interface LanguageEntry extends NavEntry {
  /** Código del idioma del destino (`lang` y `hreflang`). */
  lang: string;
}
