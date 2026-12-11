import { eq } from 'drizzle-orm';
import { getAuthRuntime, requireAuth, requireRole } from '@core/auth';
import { getStorageAdapter, isAllowedPath } from '@core/adapters/storage';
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
    .select({ path: media.path, content_type: media.content_type })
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
      'Content-Type': row.content_type,
      'Cache-Control': 'private, max-age=86400, immutable',
      'X-Content-Type-Options': 'nosniff',
      'Content-Disposition': 'inline',
    },
  });
});
