import { and, asc, eq, gt, sql } from 'drizzle-orm';
import { MAX_FILE_BYTES, UPLOAD_CHUNK_BYTES } from '@core/adapters/storage';
import type { Database } from '@core/db/client';
import { media, uploadChunks, uploads } from '@core/db/schema';
import type { Id } from '@core/domain/types';
import {
  NotFoundError,
  PayloadTooLargeError,
  TooManyRequestsError,
  ValidationError,
} from '@core/http/errors';
import { abandonedUploadsPurge } from '@core/privacy/retention';
import { uploadFieldsFrom, type IncomingFile, type UploadFields } from './mediaUpload';

/**
 * Subida por trozos (archivos de más de unos 4,5 MB): se abre una subida, el navegador manda los
 * trozos en orden y al terminar se juntan y se suben como cualquier otro archivo. Solo quien abrió
 * la subida puede mandarle trozos o terminarla.
 */

export type UploadRow = typeof uploads.$inferSelect;

export interface StartUpload {
  filename: string;
  content_type: string;
  size: number;
  fields: Record<string, string>;
  replace_id?: string | undefined;
}

export const MAX_OPEN_UPLOADS_PER_USER = 2;
export const MAX_OPEN_UPLOADS_GLOBAL = 5;
/**
 * Una subida cuenta como abierta durante una hora. Si se cierra la pestaña a medias nadie la
 * termina: pasado ese tiempo deja de ocupar sitio en el límite.
 */
export const OPEN_UPLOAD_MS = 60 * 60 * 1000;

export function chunkCount(size: number): number {
  return Math.ceil(size / UPLOAD_CHUNK_BYTES);
}

/** Abre una subida comprobando límites de subidas abiertas, tamaño y si sustituye un elemento. */
export async function startUpload(
  db: Database,
  userId: Id,
  input: StartUpload,
  now: Date = new Date(),
): Promise<UploadRow> {
  const fields = uploadFieldsFrom(input.fields);
  if (input.size > MAX_FILE_BYTES[fields.kind]) throw new PayloadTooLargeError();

  // Las abandonadas se borran aquí además de en la tarea diaria, para que no se acumulen trozos.
  await abandonedUploadsPurge.purge(db, now);

  const [counts] = await db
    .select({
      total: sql<number>`count(*)::int`,
      own: sql<number>`count(*) filter (where ${uploads.user_id} = ${userId})::int`,
    })
    .from(uploads)
    .where(gt(uploads.created_at, new Date(now.getTime() - OPEN_UPLOAD_MS)));
  if (
    (counts?.own ?? 0) >= MAX_OPEN_UPLOADS_PER_USER ||
    (counts?.total ?? 0) >= MAX_OPEN_UPLOADS_GLOBAL
  ) {
    throw new TooManyRequestsError(60);
  }

  if (input.replace_id) {
    const [found] = await db
      .select({ id: media.id })
      .from(media)
      .where(eq(media.id, input.replace_id))
      .limit(1);
    if (!found) throw new NotFoundError();
  }
  const [created] = await db
    .insert(uploads)
    .values({
      user_id: userId,
      filename: input.filename,
      content_type: input.content_type,
      size: input.size,
      fields: input.fields,
      replace_id: input.replace_id ?? null,
    })
    .returning();
  if (!created) throw new Error('No se pudo abrir la subida');
  return created;
}

async function ownUpload(db: Database, userId: Id, id: Id): Promise<UploadRow> {
  const [found] = await db
    .select()
    .from(uploads)
    .where(and(eq(uploads.id, id), eq(uploads.user_id, userId)))
    .limit(1);
  if (!found) throw new NotFoundError();
  return found;
}

/** Guarda un trozo (si se reenvía, sustituye al anterior). */
export async function putChunk(
  db: Database,
  userId: Id,
  id: Id,
  index: number,
  data: Uint8Array,
): Promise<void> {
  const upload = await ownUpload(db, userId, id);
  const total = chunkCount(upload.size);
  if (!Number.isInteger(index) || index < 0 || index >= total) throw new ValidationError(['index']);
  const expected =
    index === total - 1 ? upload.size - index * UPLOAD_CHUNK_BYTES : UPLOAD_CHUNK_BYTES;
  if (data.byteLength !== expected) throw new ValidationError(['chunk']);
  const encoded = Buffer.from(data).toString('base64');
  await db
    .insert(uploadChunks)
    .values({ upload_id: id, index, data: encoded })
    .onConflictDoUpdate({
      target: [uploadChunks.upload_id, uploadChunks.index],
      set: { data: encoded },
    });
}

/**
 * Junta los trozos (de uno en uno, para no pasar del tamaño de respuesta de la base de datos) y
 * devuelve el archivo con sus campos. La subida se borra con `finishUpload`.
 */
export async function assembleUpload(
  db: Database,
  userId: Id,
  id: Id,
): Promise<{ upload: UploadRow; file: IncomingFile; fields: UploadFields }> {
  const upload = await ownUpload(db, userId, id);
  const total = chunkCount(upload.size);
  const [counted] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(uploadChunks)
    .where(eq(uploadChunks.upload_id, id));
  if ((counted?.n ?? 0) !== total) throw new ValidationError(['chunk']);

  const data = new Uint8Array(upload.size);
  for (let index = 0; index < total; index++) {
    const [chunk] = await db
      .select({ data: uploadChunks.data })
      .from(uploadChunks)
      .where(and(eq(uploadChunks.upload_id, id), eq(uploadChunks.index, index)))
      .orderBy(asc(uploadChunks.index))
      .limit(1);
    if (!chunk) throw new ValidationError(['chunk']);
    data.set(Buffer.from(chunk.data, 'base64'), index * UPLOAD_CHUNK_BYTES);
  }
  return {
    upload,
    file: { filename: upload.filename, data, contentType: upload.content_type },
    fields: uploadFieldsFrom(upload.fields),
  };
}

/** Reclama y elimina de forma atómica una subida abierta antes de publicarla en el almacén. */
export async function claimUpload(db: Database, userId: Id, id: Id): Promise<boolean> {
  const claimed = await db
    .delete(uploads)
    .where(and(eq(uploads.id, id), eq(uploads.user_id, userId)))
    .returning({ id: uploads.id });
  return claimed.length > 0;
}

/** Cancela una subida propia abierta (borra sus trozos en cascada). */
export async function cancelUpload(db: Database, userId: Id, id: Id): Promise<void> {
  if (!(await claimUpload(db, userId, id))) throw new NotFoundError();
}

export async function finishUpload(db: Database, id: Id): Promise<void> {
  await db.delete(uploads).where(eq(uploads.id, id));
}
