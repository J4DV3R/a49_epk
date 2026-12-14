import { z } from 'astro/zod';
import { mediaBase } from '@core/db/zod';
import { MEDIA_KINDS } from '@core/domain/enums';
import type { Id } from '@core/domain/types';
import { content as defaultContent, type ContentService } from './ContentService';
import { positiveIntSchema, sitePathSchema, slugId, trimmedText } from './fields';
import { localized } from './localized';
import { resolveMediaFile } from './mediaFiles';

const CSS_FILTER_FN =
  '(?:grayscale|brightness|contrast)\\(\\s*(?:\\d+(?:\\.\\d+)?|\\.\\d+)%?\\s*\\)';

/**
 * Filtro CSS permitido para `--bn` en los retratos (ADR-0004 §2): solo `grayscale`,
 * `brightness` y `contrast` con números (opcionalmente `%`), para impedir inyección en `style`.
 */
export const CSS_FILTER_PATTERN = new RegExp(`^${CSS_FILTER_FN}(?:\\s+${CSS_FILTER_FN})*$`);

export const mediaVariantSchema = z.strictObject({
  path: sitePathSchema,
  width: positiveIntSchema,
  height: positiveIntSchema,
  /** La misma variante en AVIF (mismas medidas), para fotos con mucho grano que pesan en WebP. */
  avif: sitePathSchema.regex(/\.avif$/, 'Ruta .avif').optional(),
});

const REPO_MEDIA_PATH_PATTERN =
  /^(?:src\/assets\/media\/\d{4}\/[a-z0-9]+-[a-z0-9]+(?:-[a-z0-9]+)*\.(?:jpg|png|webp|avif)|public\/media\/docs\/[a-z0-9]+(?:-[a-z0-9]+)*-v[0-9a-z]+(?:[.-][0-9a-z]+)*\.(?:pdf|jpg|png))$/;

/** Rutas públicas existentes (`/img/…`) o rutas de subida del panel (ADR-0002 §1.2). */
export const mediaPathSchema = z.union([
  sitePathSchema,
  z.string().regex(REPO_MEDIA_PATH_PATTERN, 'Ruta de media no permitida'),
]);

const mediaFields = {
  id: slugId,
  kind: z.enum(MEDIA_KINDS),
  path: mediaPathSchema,
  content_type: z.string().regex(/^[a-z]+\/[\w.+-]+$/, 'Tipo MIME'),
  size: positiveIntSchema.nullable().optional(),
  width: positiveIntSchema.nullable().optional(),
  height: positiveIntSchema.nullable().optional(),
  alt: z.strictObject(localized(trimmedText).shape).nullable().optional(),
  /** Crédito del autor, en texto simple (no localizado, ADR-0003). */
  credit: trimmedText.nullable().optional(),
  /** Ajuste de brillo y contraste del retrato en blanco y negro (`--bn`). */
  bw_filter: trimmedText.regex(CSS_FILTER_PATTERN, 'Filtro CSS no permitido').nullable().optional(),
  variants: z.array(mediaVariantSchema).min(1).nullable().optional(),
};

function refineMedia(
  media: {
    kind?: string;
    path?: string;
    width?: number | null;
    height?: number | null;
    alt?: unknown;
    variants?: readonly { path: string; width: number; height: number }[] | null;
  },
  ctx: z.RefinementCtx,
) {
  if (media.kind === 'image') {
    for (const field of ['width', 'height', 'alt'] as const) {
      if (media[field] === undefined || media[field] === null) {
        ctx.addIssue({ code: 'custom', path: [field], message: 'Una imagen lo necesita' });
      }
    }
  }
  if (!media.variants) return;
  if (!media.variants.every((v, i, all) => i === 0 || (all[i - 1]?.width ?? 0) < v.width)) {
    ctx.addIssue({
      code: 'custom',
      path: ['variants'],
      message: 'Las variantes van de menor a mayor ancho, sin repetir',
    });
  }
  const largest = media.variants.at(-1);
  if (
    largest &&
    (largest.path !== media.path ||
      largest.width !== media.width ||
      largest.height !== media.height)
  ) {
    ctx.addIssue({
      code: 'custom',
      path: ['path'],
      message: '`path`, `width` y `height` deben ser los de la variante más grande',
    });
  }
}

/** Esquema de media refinado sobre `mediaBase.insert` (ADR-0003). */
export const mediaSchema = mediaBase.insert.extend(mediaFields).strict().superRefine(refineMedia);

export const mediaCreateSchema = mediaBase.insert
  .extend({ ...mediaFields, id: slugId.optional() })
  .strict()
  .superRefine(refineMedia);

export const mediaUpdateSchema = mediaBase.update
  .extend({
    kind: mediaFields.kind.optional(),
    path: mediaFields.path.optional(),
    content_type: mediaFields.content_type.optional(),
    size: mediaFields.size,
    width: mediaFields.width,
    height: mediaFields.height,
    alt: mediaFields.alt,
    credit: mediaFields.credit,
    bw_filter: mediaFields.bw_filter,
    variants: mediaFields.variants,
  })
  .strict();

/**
 * Lo que se edita a mano desde la biblioteca: el texto alternativo, el crédito y el filtro. La
 * ruta, el tipo y el tamaño solo los cambia el servidor al subir o sustituir el archivo, para que
 * nadie pueda servir un archivo con otro tipo ni apuntar a la foto de otro elemento.
 */
export const mediaMetaUpdateSchema = z
  .object({ alt: mediaFields.alt, credit: mediaFields.credit, bw_filter: mediaFields.bw_filter })
  .strict();

export type MediaVariant = z.infer<typeof mediaVariantSchema>;
export type Media = z.infer<typeof mediaSchema>;

/**
 * Imágenes y documentos indexados por id, tal como los usa la web: los que subió el panel, ya
 * convertidos en archivos de la web (`resolveMediaFile`). Un archivo que aún no está en esta rama
 * (p. ej., subido desde una vista previa) se deja fuera con un aviso: no rompe el build si nada lo
 * usa, y si una página lo necesita, falla ella (`No existe la imagen`).
 */
export async function listMedia(
  service: ContentService = defaultContent,
): Promise<ReadonlyMap<Id, Media>> {
  const items = await service.list('media', mediaSchema);
  const resolved = await Promise.all(
    items.map((item) =>
      resolveMediaFile(item).catch((error: unknown) => {
        console.warn(`[media] ${error instanceof Error ? error.message : String(error)}`);
        return undefined;
      }),
    ),
  );
  return new Map(resolved.flatMap((item) => (item ? [[item.id, item] as const] : [])));
}

/** Una imagen por id; falla si el contenido apunta a una que no existe. */
export async function getImage(id: Id, service: ContentService = defaultContent): Promise<Media> {
  const found = await service.get('media', id, mediaSchema);
  if (!found) throw new Error(`No existe la imagen "${id}"`);
  return resolveMediaFile(found);
}

/**
 * Archivo principal de una imagen: la variante más grande (la del JSON-LD y la del visor).
 * Con los nombres de ADR-0003 son el `path`, `width` y `height` de la propia fila.
 */
export function largestVariant(media: Media): MediaVariant {
  const { id, path, width, height } = media;
  if (width == null || height == null) {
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
