import { eq } from 'drizzle-orm';
import { getAuthRuntime, requireAuth, requireRole } from '@core/auth';
import { getStorageAdapter, isAllowedPath, MEDIA_RULES } from '@core/adapters/storage';
import { media } from '@core/db/schema';
import { NotFoundError, ServiceUnavailableError } from '@core/http/errors';
import { pipeline } from '@core/http/pipeline';
import { redirect } from '@core/http/responses';

export const prerender = false;

const authUser = requireAuth();

/**
 * Archivo de un elemento de la biblioteca, para las miniaturas y la vista previa del panel. Los
 * subidos desde el panel se leen del almacén (aún pueden no estar publicados); los de siempre
 * (`/img/…`) están en la web y se redirige a ellos. Un archivo nunca se sobrescribe (cada subida
 * tiene ruta nueva), así que el navegador puede guardarlo en caché.
 */
export const GET = pipeline(
  authUser,
  requireRole('read', 'media'),
)(async (ctx) => {
  const id = ctx.astro?.params.id;
  if (!id) throw new NotFoundError();
  const [row] = await getAuthRuntime()
    .db()
    .select({ path: media.path })
    .from(media)
    .where(eq(media.id, id));
  if (!row) throw new NotFoundError();
  if (row.path.startsWith('/')) return redirect(row.path, 302);
  if (!isAllowedPath(row.path)) throw new NotFoundError();

  const storage = getStorageAdapter();
  if (!storage) throw new ServiceUnavailableError();
  const data = await storage.read(row.path);
  return new Response(new Uint8Array(data), {
    headers: {
      // El tipo sale de la extensión de la ruta (las mismas reglas que al subir), no de la fila, y
      // la respuesta va aislada: aunque el archivo tuviera HTML dentro, nunca se ejecuta.
      'Content-Type': contentTypeOf(row.path),
      'Content-Security-Policy':
        "sandbox; default-src 'none'; img-src 'self'; style-src 'unsafe-inline'",
      'Cache-Control': 'private, max-age=86400, immutable',
      'X-Content-Type-Options': 'nosniff',
      'Content-Disposition': 'inline',
    },
  });
});

/** Tipo de un archivo del panel según su extensión; si no es de los permitidos, se descarga. */
function contentTypeOf(path: string): string {
  const ext = path.slice(path.lastIndexOf('.') + 1).toLowerCase();
  for (const rules of Object.values(MEDIA_RULES)) {
    const type = (rules.types as Record<string, string>)[ext];
    if (type) return type;
  }
  return 'application/octet-stream';
}
