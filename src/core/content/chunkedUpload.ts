import { and, asc, eq, sql } from 'drizzle-orm';
import { MAX_FILE_BYTES, UPLOAD_CHUNK_BYTES } from '@core/adapters/storage';
import type { Database } from '@core/db/client';
import { media, uploadChunks, uploads } from '@core/db/schema';
import type { Id } from '@core/domain/types';
import { NotFoundError, PayloadTooLargeError, ValidationError } from '@core/http/errors';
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

export function chunkCount(size: number): number {
  return Math.ceil(size / UPLOAD_CHUNK_BYTES);
}

/** Abre una subida comprobando el tamaño para su tipo y, si sustituye, que el elemento exista. */
export async function startUpload(
  db: Database,
  userId: Id,
  input: StartUpload,
): Promise<UploadRow> {
  const fields = uploadFieldsFrom(input.fields);
  if (input.size > MAX_FILE_BYTES[fields.kind]) throw new PayloadTooLargeError();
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

export async function finishUpload(db: Database, id: Id): Promise<void> {
  await db.delete(uploads).where(eq(uploads.id, id));
}
