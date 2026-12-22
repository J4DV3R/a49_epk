import { eq } from 'drizzle-orm';
import { isAllowedPath, type StorageAdapter } from '@core/adapters/storage';
import type { Database } from '@core/db/client';
import { media } from '@core/db/schema';
import { MEDIA_KINDS, type MediaKind } from '@core/domain/enums';
import type { Id } from '@core/domain/types';
import { NotFoundError, ValidationError } from '@core/http/errors';
import { mediaCreateSchema, mediaUpdateSchema } from './media';
import { assertPublishableFields } from './publishable';

/**
 * Subir y sustituir archivos de la biblioteca (RF-35, CU-17), lo comparten la subida en una
 * petición (`/api/admin/media`, `/api/admin/media/[id]/replace`) y la subida por trozos
 * (`/api/admin/uploads`). El archivo va al almacén y sus datos a la tabla `media`.
 */

export type MediaRow = typeof media.$inferSelect;

/** Datos que acompañan al archivo (campos del formulario). */
export interface UploadFields {
  kind: MediaKind;
  name?: string;
  version?: string;
  alt?: { es: string; en?: string };
  credit?: string;
  bwFilter?: string;
  width?: number;
  height?: number;
}

export interface IncomingFile {
  filename: string;
  data: Uint8Array;
  contentType?: string;
}

function textField(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed ? trimmed : undefined;
}

function intField(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isInteger(value)) return value;
  if (typeof value !== 'string' || !value.trim()) return undefined;
  const parsed = Number(value);
  return Number.isInteger(parsed) ? parsed : undefined;
}

function parseAlt(form: Record<string, unknown>): { es: string; en?: string } | undefined {
  const rawAlt = textField(form.alt);
  if (rawAlt) {
    try {
      return JSON.parse(rawAlt) as { es: string; en?: string };
    } catch {
      return { es: rawAlt };
    }
  }
  const es = textField(form.alt_es);
  const en = textField(form.alt_en);
  if (!es && !en) return undefined;
  return { es: es ?? '', ...(en ? { en } : {}) };
}

/** Lee los campos del formulario de subida (texto), sin el archivo. */
export function uploadFieldsFrom(form: Record<string, unknown>): UploadFields {
  const kind = textField(form.kind) ?? 'image';
  if (!(MEDIA_KINDS as readonly string[]).includes(kind)) throw new ValidationError(['kind']);
  const out: UploadFields = { kind: kind as MediaKind };
  const name = textField(form.name);
  const version = textField(form.version);
  const alt = parseAlt(form);
  const credit = textField(form.credit);
  const bwFilter = textField(form.bw_filter);
  const width = intField(form.width);
  const height = intField(form.height);
  if (name) out.name = name;
  if (version) out.version = version;
  if (alt) out.alt = alt;
  if (credit) out.credit = credit;
  if (bwFilter) out.bwFilter = bwFilter;
  if (width !== undefined) out.width = width;
  if (height !== undefined) out.height = height;
  assertPublishableFields({ alt, credit });
  return out;
}

/** El archivo del formulario (`file`), o 400 si no viene. */
export async function incomingFileFrom(value: unknown): Promise<IncomingFile> {
  if (!(value instanceof Blob) || typeof (value as File).name !== 'string') {
    throw new ValidationError(['file']);
  }
  return {
    filename: (value as File).name,
    data: new Uint8Array(await value.arrayBuffer()),
    ...(value.type ? { contentType: value.type } : {}),
  };
}

function uploadInput(file: IncomingFile, fields: UploadFields, name?: string) {
  const fileName = fields.name ?? name;
  return {
    kind: fields.kind,
    filename: file.filename,
    data: file.data,
    ...(file.contentType ? { contentType: file.contentType } : {}),
    ...(fileName ? { name: fileName } : {}),
    ...(fields.version ? { version: fields.version } : {}),
  };
}

/** Sube un archivo nuevo y crea su fila. Valida metadatos antes de escribir y, si falla el guardado, borra el archivo. */
export async function createMedia(
  db: Database,
  storage: StorageAdapter,
  file: IncomingFile,
  fields: UploadFields,
): Promise<{ item: MediaRow; commit: string | undefined }> {
  const placeholder =
    fields.kind === 'image'
      ? { path: 'src/assets/media/2026/000000000000-check.jpg', content_type: 'image/jpeg' }
      : { path: 'public/media/docs/check-v1.pdf', content_type: 'application/pdf' };
  const buildRecord = (meta: { kind: string; path: string; content_type: string; size: number }) =>
    mediaCreateSchema.parse({
      kind: meta.kind,
      path: meta.path,
      content_type: meta.content_type,
      size: meta.size,
      ...(fields.width !== undefined ? { width: fields.width } : {}),
      ...(fields.height !== undefined ? { height: fields.height } : {}),
      ...(fields.alt ? { alt: fields.alt } : {}),
      ...(fields.credit ? { credit: fields.credit } : {}),
      ...(fields.bwFilter ? { bw_filter: fields.bwFilter } : {}),
    });

  buildRecord({
    kind: fields.kind,
    ...placeholder,
    size: Math.max(1, file.data.byteLength),
  });

  const stored = await storage.put(uploadInput(file, fields));
  try {
    const parsed = buildRecord({
      kind: stored.kind,
      path: stored.path,
      content_type: stored.contentType,
      size: stored.size,
    });
    const [created] = await db.insert(media).values(parsed).returning();
    if (!created) throw new Error('No se pudo guardar el registro de media');
    return { item: created, commit: stored.commit };
  } catch (error) {
    await storage.delete(stored.path).catch(() => undefined);
    throw error;
  }
}

/**
 * Nombre base de un documento ya subido (`public/media/docs/rider-tecnico-v8.pdf` →
 * `rider-tecnico`), para que la versión nueva conserve el nombre si no se escribe otro.
 */
export function documentBaseName(path: string): string | undefined {
  return /\/([a-z0-9]+(?:-[a-z0-9]+)*?)-v[0-9a-z]+(?:[.-][0-9a-z]+)*\.[a-z]+$/.exec(path)?.[1];
}

/**
 * Sustituye el archivo de `id` conservando el id: cambia en todos los sitios donde se usa. El alt,
 * el crédito y el filtro se conservan si no se dan otros.
 *
 * Va en tres pasos para que un fallo nunca deje la fila apuntando a un archivo borrado (el build
 * fallaría y no se podría publicar): se valida todo, se sube el archivo nuevo sin tocar el
 * anterior, se actualiza la fila (si falla, se borra el nuevo) y solo entonces se borra el
 * anterior, si lo subió el panel (las fotos de siempre, en `public/img`, no se tocan). Si ese
 * último borrado falla, queda un archivo sin usar, que no rompe nada.
 */
export async function replaceMedia(
  db: Database,
  storage: StorageAdapter,
  id: Id,
  file: IncomingFile,
  fields: UploadFields,
): Promise<{ item: MediaRow; previous: string; commit: string | undefined }> {
  const [current] = await db.select().from(media).where(eq(media.id, id)).limit(1);
  if (!current) throw new NotFoundError();
  if (fields.kind !== current.kind) throw new ValidationError(['kind']);
  if (current.kind === 'document' && !fields.version) throw new ValidationError(['version']);
  // Una imagen necesita sus medidas (las manda el navegador al prepararla).
  if (current.kind === 'image' && (!fields.width || !fields.height)) {
    throw new ValidationError(['width', 'height']);
  }

  const patchFor = (stored: { kind: string; path: string; contentType: string; size: number }) =>
    mediaUpdateSchema.parse({
      kind: stored.kind,
      path: stored.path,
      content_type: stored.contentType,
      size: stored.size,
      width: fields.width ?? null,
      height: fields.height ?? null,
      // Las variantes de las fotos de siempre ya no valen: las nuevas salen en el build.
      variants: null,
      ...(fields.alt ? { alt: fields.alt } : {}),
      ...(fields.credit ? { credit: fields.credit } : {}),
      ...(fields.bwFilter ? { bw_filter: fields.bwFilter } : {}),
    });
  // Antes de tocar el repositorio: los datos del formulario tienen que ser válidos.
  patchFor({
    kind: current.kind,
    path: current.path,
    contentType: current.content_type,
    size: file.data.byteLength,
  });

  const baseName = current.kind === 'document' ? documentBaseName(current.path) : undefined;
  const stored = await storage.put(uploadInput(file, fields, baseName));
  let updated: MediaRow | undefined;
  try {
    [updated] = await db.update(media).set(patchFor(stored)).where(eq(media.id, id)).returning();
    if (!updated) throw new NotFoundError();
  } catch (error) {
    await storage.delete(stored.path).catch(() => undefined);
    throw error;
  }

  if (isAllowedPath(current.path) && current.path !== stored.path) {
    await storage.delete(current.path).catch((error: unknown) => {
      console.warn(
        `[media] no se pudo borrar ${current.path}: ${error instanceof Error ? error.message : String(error)}`,
      );
    });
  }
  return { item: updated, previous: current.path, commit: stored.commit };
}
