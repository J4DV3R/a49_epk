/**
 * Forma de las rutas que crea el panel al subir archivos (ADR-0002 §1.2). Única definición: la usan
 * las reglas de los almacenes (`adapters/storage/policy.ts`) y el esquema de `media`.
 * - Imágenes: `src/assets/media/<aaaa>/<id>-<slug>.<ext>`.
 * - Documentos y descargables: `public/media/docs/<slug>-v<versión>.<ext>`.
 */
export const REPO_IMAGE_PATH =
  /^src\/assets\/media\/\d{4}\/[a-z0-9]+-[a-z0-9]+(?:-[a-z0-9]+)*\.(?:jpg|png|webp|avif)$/;
export const REPO_DOCUMENT_PATH =
  /^public\/media\/docs\/[a-z0-9]+(?:-[a-z0-9]+)*-v[0-9a-z]+(?:[.-][0-9a-z]+)*\.(?:pdf|jpg|png)$/;

/** La ruta está en una de las carpetas del panel y tiene la forma que generan sus reglas. */
export function isRepoMediaPath(path: string): boolean {
  return REPO_IMAGE_PATH.test(path) || REPO_DOCUMENT_PATH.test(path);
}
