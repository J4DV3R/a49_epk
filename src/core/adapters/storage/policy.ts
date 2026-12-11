import { randomBytes } from 'node:crypto';
import {
  BadRequestError,
  PayloadTooLargeError,
  UnsupportedMediaTypeError,
} from '../../http/errors';
import type { MediaKind, UploadInput } from './types';

/**
 * Reglas comunes de los almacenes (ADR-0002 §1.2, R-24):
 * - Solo dos carpetas: imágenes en `src/assets/media/<aaaa>/<id>-<slug>.<ext>` (la web genera sus
 *   variantes) y documentos o archivos descargables tal cual (PDF, y fotos o logos en JPG o PNG
 *   para el kit de prensa) en `public/media/docs/<slug>-v<versión>.<ext>`.
 * - Lista blanca de extensiones por tipo, y el contenido real (firma de los primeros bytes)
 *   tiene que coincidir con la extensión y con el tipo declarado. Sin SVG (puede llevar scripts).
 * - Nombre con id único: nunca se sobrescribe un archivo.
 * - Tamaño máximo por petición en Vercel: unos 4,5 MB (R-23). Un archivo mayor se sube por
 *   trozos (`/api/admin/uploads`) hasta `MAX_FILE_BYTES` de su tipo.
 */
export const MAX_UPLOAD_BYTES = 4_500_000;

/**
 * Tamaño máximo de un archivo completo. Las imágenes se reducen en el navegador antes de subirlas;
 * los documentos pueden llegar por trozos. GitHub admite hasta 100 MB por archivo.
 */
export const MAX_FILE_BYTES = { image: 15_000_000, document: 40_000_000 } as const;

/**
 * Tamaño máximo de cada trozo de una subida por trozos (en base64 ocupa un 33 % más y debe caber
 * en una petición de Vercel). El navegador usa el mismo valor (`CHUNK_BYTES` del panel).
 */
export const UPLOAD_CHUNK_BYTES = 3_500_000;

export const MEDIA_RULES = {
  image: {
    root: 'src/assets/media',
    types: { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp', avif: 'image/avif' },
  },
  document: {
    root: 'public/media/docs',
    types: { pdf: 'application/pdf', jpg: 'image/jpeg', png: 'image/png' },
  },
} as const satisfies Record<MediaKind, { root: string; types: Record<string, string> }>;

type Extension = {
  [K in MediaKind]: keyof (typeof MEDIA_RULES)[K]['types'];
}[MediaKind];

const EXTENSION_ALIASES: Readonly<Record<string, string>> = { jpeg: 'jpg' };

const startsWith = (data: Uint8Array, bytes: readonly number[], offset = 0) =>
  data.length >= offset + bytes.length && bytes.every((byte, i) => data[offset + i] === byte);

const ascii = (text: string) => [...text].map((char) => char.charCodeAt(0));

/** Tipo real del contenido según su firma, o `null` si no es uno de los permitidos. */
export function sniffFileType(data: Uint8Array): Extension | null {
  if (startsWith(data, [0xff, 0xd8, 0xff])) return 'jpg';
  if (startsWith(data, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'png';
  if (startsWith(data, ascii('RIFF')) && startsWith(data, ascii('WEBP'), 8)) return 'webp';
  if (startsWith(data, ascii('ftyp'), 4)) {
    // Caja ftyp de ISO-BMFF: marca principal y compatibles (avif / avis).
    const size = new DataView(data.buffer, data.byteOffset, data.byteLength).getUint32(0);
    const end = Math.min(size, data.length);
    for (let i = 8; i + 4 <= end; i += 4) {
      if (i === 12) continue; // versión menor
      const brand = String.fromCharCode(...data.subarray(i, i + 4));
      if (brand === 'avif' || brand === 'avis') return 'avif';
    }
    return null;
  }
  if (startsWith(data, ascii('%PDF-'))) return 'pdf';
  return null;
}

/** Slug ASCII para rutas: minúsculas, números y guiones. */
export function slugify(value: string, fallback = 'archivo'): string {
  const slug = value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
    .replace(/-+$/g, '');
  return slug || fallback;
}

/** Id corto y aleatorio para el nombre de las imágenes. */
export function newMediaId(): string {
  return randomBytes(6).toString('hex');
}

const VERSION_PATTERN = /^[0-9a-z]+(?:[.-][0-9a-z]+)*$/;

const IMAGE_PATH =
  /^src\/assets\/media\/\d{4}\/[a-z0-9]+-[a-z0-9]+(?:-[a-z0-9]+)*\.(?:jpg|png|webp|avif)$/;
const DOCUMENT_PATH =
  /^public\/media\/docs\/[a-z0-9]+(?:-[a-z0-9]+)*-v[0-9a-z]+(?:[.-][0-9a-z]+)*\.(?:pdf|jpg|png)$/;

/** La ruta está en una de las carpetas del panel y tiene la forma que generan estas reglas. */
export function isAllowedPath(path: string): boolean {
  return IMAGE_PATH.test(path) || DOCUMENT_PATH.test(path);
}

export function assertAllowedPath(path: string): void {
  if (!isAllowedPath(path)) throw new BadRequestError('invalid_path');
}

export interface UploadPlan {
  path: string;
  kind: MediaKind;
  contentType: string;
  size: number;
}

export interface PlanOptions {
  now?: Date;
  newId?: () => string;
}

function extensionOf(filename: string): string {
  const match = /\.([A-Za-z0-9]+)$/.exec(filename.trim());
  const ext = match?.[1]?.toLowerCase() ?? '';
  return (Object.hasOwn(EXTENSION_ALIASES, ext) ? EXTENSION_ALIASES[ext] : undefined) ?? ext;
}

function baseName(filename: string): string {
  const name = filename.split(/[\\/]/).at(-1) ?? '';
  return name.replace(/\.[^.]*$/, '');
}

/** Comprueba la subida y decide su ruta. Lanza 400/413/415 si no cumple las reglas. */
export function planUpload(
  input: UploadInput,
  { now = new Date(), newId = newMediaId }: PlanOptions = {},
): UploadPlan {
  // Object.hasOwn: "toString", "__proto__"… no son tipos de media (400, no 500).
  if (!Object.hasOwn(MEDIA_RULES, input.kind)) throw new BadRequestError('invalid_kind');
  const rules = MEDIA_RULES[input.kind];
  const size = input.data.byteLength;
  if (size === 0) throw new BadRequestError('empty_file');
  if (size > MAX_FILE_BYTES[input.kind]) throw new PayloadTooLargeError();

  const types: Readonly<Record<string, string>> = rules.types;
  const ext = extensionOf(input.filename);
  const contentType = Object.hasOwn(types, ext) ? types[ext] : undefined;
  if (!contentType) throw new UnsupportedMediaTypeError();
  if (sniffFileType(input.data) !== ext) throw new UnsupportedMediaTypeError();
  if (input.contentType !== undefined) {
    const declared = input.contentType.split(';')[0]?.trim().toLowerCase();
    if (declared !== contentType) throw new UnsupportedMediaTypeError();
  }

  const slug = slugify(input.name ?? baseName(input.filename));
  let path: string;
  if (input.kind === 'image') {
    const id = newId();
    if (!/^[a-z0-9]+$/.test(id))
      throw new Error('El id de media debe ser alfanumérico en minúsculas.');
    path = `${rules.root}/${now.getUTCFullYear()}/${id}-${slug}.${ext}`;
  } else {
    const version = (input.version ?? '').trim().toLowerCase().replace(/^v/, '');
    if (!VERSION_PATTERN.test(version) || version.length > 20) {
      throw new BadRequestError('invalid_version');
    }
    path = `${rules.root}/${slug}-v${version}.${ext}`;
  }
  assertAllowedPath(path);
  return { path, kind: input.kind, contentType, size };
}
