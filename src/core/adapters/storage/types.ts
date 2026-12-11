/**
 * Archivos del panel (Adapter, ADR-0002 §1.2). Hoy se guardan en este repositorio con commits
 * `media:` (`GitHubRepoStorage`); en pruebas, en memoria (`MemoryStorage`). Las reglas de rutas,
 * extensiones y tipo real son las mismas para todos (`policy.ts`).
 */

/** Imagen (se procesa con `<Picture>` en el build) o documento (se sirve tal cual). */
export type MediaKind = 'image' | 'document';

export interface UploadInput {
  kind: MediaKind;
  /** Nombre original del archivo: de él salen la extensión y, si no hay `name`, el slug. */
  filename: string;
  data: Uint8Array;
  /** Tipo que declara el navegador; si no coincide con el real, se rechaza. */
  contentType?: string;
  /** Nombre legible para la ruta (p. ej., "Rider técnico"); por defecto, el del archivo. */
  name?: string;
  /** Versión del documento (obligatoria en documentos: `<slug>-v<versión>.pdf`). */
  version?: string;
}

export interface StoredFile {
  /** Ruta en el repositorio, que se guarda en `media.path`. */
  path: string;
  kind: MediaKind;
  contentType: string;
  size: number;
  /** Commit que añadió el archivo (si el almacén usa git). */
  commit?: string;
}

export interface StorageAdapter {
  /** Guarda un archivo nuevo. Nunca sobrescribe: si la ruta existe, `ConflictError`. */
  put(input: UploadInput): Promise<StoredFile>;
  /**
   * Sustituye un archivo: guarda el nuevo y borra `previous` (si es una ruta del panel) en un
   * solo cambio, para que la web se publique una vez y nunca quede sin ninguno de los dos.
   */
  replace(input: UploadInput, previous: string | null): Promise<StoredFile>;
  /** Borra un archivo subido por el panel (solo rutas permitidas). */
  delete(path: string): Promise<void>;
  /** Contenido de un archivo subido por el panel (miniaturas del panel antes de publicar). */
  read(path: string): Promise<Uint8Array>;
}
