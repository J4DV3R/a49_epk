import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { APIRoute } from 'astro';
import sharp from 'sharp';
import { brandLogo } from '@core/content/brand';
import { mediaSource } from '@core/content/mediaFiles';

/**
 * Logo en JPG para los datos estructurados (`/og/logo.jpg`, el `logo` de MusicGroup): el elemento
 * `logo` de la biblioteca sobre fondo negro, como mucho a 1080 px.
 */
export const GET: APIRoute = async () => {
  const path = mediaSource(await brandLogo());
  if (path.includes('..')) throw new Error(`Ruta no válida: "${path}"`);
  const body = await sharp(await readFile(join(process.cwd(), path)))
    .resize(1080, 1080, { fit: 'inside', withoutEnlargement: true })
    .flatten({ background: '#000000' })
    .jpeg({ quality: 90, mozjpeg: true })
    .toBuffer();
  return new Response(new Uint8Array(body), { headers: { 'Content-Type': 'image/jpeg' } });
};
