import type { APIRoute, GetStaticPaths } from 'astro';
import { epkContent } from '@modules/epk/content';
import { kitZip } from '@modules/epk/kit';
import { KIT_ZIP_NAME } from '@modules/epk/routes';
import type { EpkFile } from '@modules/epk/view';

/**
 * ZIP del kit de prensa (RF-21), generado en el build con los archivos aprobados del kit. Solo
 * existe si el kit tiene más de un archivo (con uno, basta con su descarga suelta).
 */
export const getStaticPaths = (async () => {
  const { kit } = await epkContent('es');
  return kit.length > 1 ? [{ params: { archive: KIT_ZIP_NAME }, props: { kit } }] : [];
}) satisfies GetStaticPaths;

interface Props {
  kit: EpkFile[];
}

export const GET: APIRoute<Props> = async ({ props }) =>
  new Response(await kitZip(props.kit), {
    headers: {
      'Content-Type': 'application/zip',
      'Content-Disposition': `attachment; filename="${KIT_ZIP_NAME}"`,
    },
  });
