import { adminRequest, type AdminApiResult } from './api';
import { prepareImageForUpload } from './imageResize';

/**
 * Biblioteca de media en el panel (solo cliente): tipos, miniaturas y subida. La usan la página
 * de media, el selector de los formularios, las fotos de las galerías y los bloques de página.
 */

export type MediaKind = 'image' | 'document';

export interface MediaItem {
  id: string;
  kind: MediaKind;
  path: string;
  content_type: string;
  size: number | null;
  width: number | null;
  height: number | null;
  alt: { es?: string; en?: string } | null;
  credit: string | null;
  bw_filter: string | null;
}

/** Dónde se usa un archivo (`/api/admin/media/usages`). */
export interface MediaUsage {
  entity: string;
  id: string;
  label: string;
  /** Campo que lo usa (`poster_id`…), si el registro tiene varios. */
  field: string | null;
  href: string | null;
}

/** Tamaño de cada trozo al subir archivos grandes (por debajo del límite de Vercel, 4,5 MB). */
export const CHUNK_BYTES = 3_500_000;

/** Tamaño máximo de un archivo descargable (como `MAX_FILE_BYTES.document` del servidor). */
export const MAX_DOCUMENT_BYTES = 40_000_000;

/** Archivo de un elemento para verlo en el panel (miniatura o enlace). */
export function mediaFileUrl(item: Pick<MediaItem, 'id'> & { path?: string }): string {
  const base = `/api/admin/media/${encodeURIComponent(item.id)}/file`;
  return item.path ? `${base}?v=${encodeURIComponent(item.path)}` : base;
}

/** Nombre legible: el texto alternativo o el nombre del archivo. */
export function mediaName(item: MediaItem): string {
  return item.alt?.es || item.path.split('/').at(-1) || item.id;
}

export function isPdf(item: Pick<MediaItem, 'content_type'>): boolean {
  return item.content_type === 'application/pdf';
}

export async function listMediaItems(): Promise<MediaItem[] | null> {
  const res = await adminRequest<{ items: MediaItem[] }>('/api/admin/media');
  return res.ok ? res.data.items : null;
}

export async function listMediaUsages(): Promise<Record<string, MediaUsage[]>> {
  const res = await adminRequest<{ usages: Record<string, MediaUsage[]> }>(
    '/api/admin/media/usages',
  );
  return res.ok ? res.data.usages : {};
}

/** Datos que acompañan al archivo. */
export interface UploadMeta {
  altEs?: string;
  altEn?: string;
  credit?: string;
  bwFilter?: string;
  /** Versión del documento (parte del nombre del archivo: `<nombre>-v<versión>.pdf`). */
  version?: string;
  /** Nombre del archivo en el repositorio; por defecto, el del archivo subido. */
  name?: string;
}

/** Archivo listo para subir: las imágenes ya reducidas en el navegador, con sus medidas. */
export interface PreparedFile {
  file: File;
  kind: MediaKind;
  width?: number;
  height?: number;
  /** Aviso de la reducción (`"5,1 MB → 1,2 MB"`), si se redujo. */
  resized?: { before: number; after: number };
}

export function isPdfFile(file: File): boolean {
  return file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
}

/**
 * Prepara un archivo: una imagen para la web se reduce en el navegador; un PDF o un archivo
 * descargable se sube tal cual (por trozos si pasa de `CHUNK_BYTES`).
 */
export async function prepareFile(file: File, kind: MediaKind): Promise<PreparedFile> {
  if (kind === 'document') return { file, kind };
  const prepared = await prepareImageForUpload(file);
  return {
    file: prepared.file,
    kind,
    width: prepared.width,
    height: prepared.height,
    ...(prepared.resized
      ? { resized: { before: prepared.originalSize, after: prepared.finalSize } }
      : {}),
  };
}

function metaFields(prepared: PreparedFile, meta: UploadMeta): Record<string, string> {
  const out: Record<string, string> = { kind: prepared.kind };
  if (prepared.kind === 'image') {
    if (prepared.width) out.width = String(prepared.width);
    if (prepared.height) out.height = String(prepared.height);
    if (meta.altEs?.trim()) out.alt_es = meta.altEs.trim();
    if (meta.altEn?.trim()) out.alt_en = meta.altEn.trim();
    if (meta.bwFilter?.trim()) out.bw_filter = meta.bwFilter.trim();
  } else {
    out.version = meta.version?.trim() || '1';
  }
  if (meta.credit?.trim()) out.credit = meta.credit.trim();
  if (meta.name?.trim()) out.name = meta.name.trim();
  return out;
}

/**
 * Sube un archivo nuevo, o sustituye el de `replaceId` (mismo id: cambia en todos los sitios donde
 * se usa). Hasta `CHUNK_BYTES`, en una sola petición; si pasa, por trozos (`/api/admin/uploads`).
 */
export async function uploadMedia(
  prepared: PreparedFile,
  meta: UploadMeta,
  csrfToken: string,
  options: { replaceId?: string; onProgress?: (fraction: number) => void } = {},
): Promise<AdminApiResult<{ item: MediaItem }>> {
  const fields = metaFields(prepared, meta);
  const target = options.replaceId
    ? `/api/admin/media/${encodeURIComponent(options.replaceId)}/replace`
    : '/api/admin/media';

  if (prepared.file.size <= CHUNK_BYTES) {
    const fd = new FormData();
    for (const [key, value] of Object.entries(fields)) fd.set(key, value);
    fd.set('file', prepared.file);
    options.onProgress?.(0);
    const res = await adminRequest<{ item: MediaItem }>(target, {
      method: 'POST',
      formData: fd,
      csrfToken,
    });
    options.onProgress?.(1);
    return res;
  }

  const start = await adminRequest<{ upload: { id: string } }>('/api/admin/uploads', {
    method: 'POST',
    body: {
      filename: prepared.file.name,
      content_type: prepared.file.type,
      size: prepared.file.size,
      fields,
      ...(options.replaceId ? { replace_id: options.replaceId } : {}),
    },
    csrfToken,
  });
  if (!start.ok) return start;
  const uploadId = start.data.upload.id;
  const total = Math.ceil(prepared.file.size / CHUNK_BYTES);
  for (let index = 0; index < total; index++) {
    options.onProgress?.(index / total);
    const chunk = prepared.file.slice(index * CHUNK_BYTES, (index + 1) * CHUNK_BYTES);
    const fd = new FormData();
    fd.set('chunk', chunk, `${index}.part`);
    const sent = await adminRequest(`/api/admin/uploads/${uploadId}/${index}`, {
      method: 'POST',
      formData: fd,
      csrfToken,
    });
    if (!sent.ok) {
      void adminRequest(`/api/admin/uploads/${uploadId}`, { method: 'DELETE', csrfToken });
      return sent;
    }
  }
  options.onProgress?.(1);
  return adminRequest<{ item: MediaItem }>(`/api/admin/uploads/${uploadId}/complete`, {
    method: 'POST',
    csrfToken,
  });
}
