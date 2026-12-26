import type { ImageMetadata } from 'astro';
import type { Media, MediaVariant } from './media';

/**
 * Archivos que sube el panel (ADR-0002 §1.2) convertidos en archivos de la web al generarla:
 *
 * - **Documentos** (`public/media/docs/…`): se sirven tal cual; su dirección es la ruta sin
 *   `public` (`/media/docs/…`).
 * - **Imágenes** (`src/assets/media/…`): no se sirven tal cual. En el build, `astro:assets` genera
 *   sus variantes (WebP y AVIF de 400, 800, 1400 y 2000 px, sin pasar del original) igual que las
 *   fotos de `public/img/`, y la fila pasa a apuntar a ellas.
 *
 * Las de `public/img/` (las de siempre, con sus variantes ya hechas) no cambian.
 */

export const REPO_IMAGE_ROOT = 'src/assets/media/';
export const PUBLIC_ROOT = 'public/';

/** Anchos de las variantes de una imagen subida (los mismos que las de `public/img/`). */
export const UPLOAD_IMAGE_WIDTHS = [400, 800, 1400, 2000] as const;

export const isRepoImagePath = (path: string) => path.startsWith(REPO_IMAGE_ROOT);

/** Dirección en la web de un archivo de `public/` (o la misma ruta si ya lo es). */
export function publicUrl(path: string): string {
  return path.startsWith(PUBLIC_ROOT) ? path.slice(PUBLIC_ROOT.length - 1) : path;
}

/** Archivo de origen en el repositorio: `public/…` para las rutas de la web, o la del panel. */
export function sourceFile(path: string): string {
  return path.startsWith('/') ? `public${path}` : path;
}

/** Anchos de las variantes para un original de `width` px, de menor a mayor y sin repetir. */
export function variantWidths(width: number): number[] {
  const widths = UPLOAD_IMAGE_WIDTHS.filter((w) => w < width) as number[];
  const largest = Math.min(width, UPLOAD_IMAGE_WIDTHS.at(-1) ?? width);
  if (!widths.includes(largest)) widths.push(largest);
  return widths;
}

/**
 * El dossier de diciembre de 2026 sustituye a los dos anteriores (USR 2026-12-26). La base de datos
 * sigue apuntando a ellos hasta que se cambie el archivo desde el panel, así que su fila pasa al
 * nuevo al generar la web. Sus direcciones antiguas redirigen a la nueva en `vercel.json`.
 */
const NEW_DOSSIER = { path: '/media/docs/dossier-a49.pdf', size: 6827447 };
const OLD_DOSSIERS: readonly string[] = [
  '/media/docs/a49-dossier.pdf',
  'public/media/docs/dossier-a-49-v1.pdf',
];

export type ImageLoader = (path: string) => Promise<ImageMetadata | undefined>;

export type VariantRenderer = (
  image: ImageMetadata,
  width: number,
  format: 'webp' | 'avif',
) => Promise<string>;

const repoImages = import.meta.glob<ImageMetadata>(
  '/src/assets/media/**/*.{jpg,jpeg,png,webp,avif}',
  { import: 'default' },
);

const loadRepoImage: ImageLoader = async (path) => {
  const load = repoImages[`/${path}`];
  return load ? load() : undefined;
};

const renderWithAstro: VariantRenderer = async (image, width, format) => {
  const { getImage } = await import('astro:assets');
  const result = await getImage({
    src: image,
    width,
    format,
    quality: format === 'avif' ? 60 : 80,
  });
  return result.src;
};

/** Archivo de origen de cada fila ya convertida (para la imagen OG o el ZIP del kit). */
const sources = new WeakMap<object, string>();

/** Archivo del repositorio del que sale una fila de media (antes de convertirla). */
export function mediaSource(media: object & { path: string }): string {
  return sources.get(media) ?? sourceFile(media.path);
}

/**
 * La fila tal como la usa la web. Falla si una imagen subida no está en el repositorio: mejor no
 * publicar que publicar con la foto rota.
 */
export async function resolveMediaFile(
  media: Media,
  load: ImageLoader = loadRepoImage,
  render: VariantRenderer = renderWithAstro,
): Promise<Media> {
  if (media.kind === 'document') {
    if (OLD_DOSSIERS.includes(media.path)) return { ...media, ...NEW_DOSSIER };
    if (!media.path.startsWith(PUBLIC_ROOT)) return media;
    const resolved = { ...media, path: publicUrl(media.path) };
    sources.set(resolved, media.path);
    return resolved;
  }
  if (!isRepoImagePath(media.path)) return media;

  const image = await load(media.path);
  if (!image) throw new Error(`No está en el repositorio la imagen "${media.id}" (${media.path})`);
  const variants: MediaVariant[] = [];
  for (const width of variantWidths(image.width)) {
    const height = Math.round((image.height * width) / image.width);
    const [webp, avif] = await Promise.all([
      render(image, width, 'webp'),
      render(image, width, 'avif'),
    ]);
    variants.push({ path: webp, width, height, avif });
  }
  const largest = variants.at(-1) as MediaVariant;
  const resolved: Media = {
    ...media,
    path: largest.path,
    width: largest.width,
    height: largest.height,
    variants,
  };
  sources.set(resolved, media.path);
  return resolved;
}
