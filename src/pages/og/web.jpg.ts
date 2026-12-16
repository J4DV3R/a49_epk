import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { APIRoute } from 'astro';
import sharp from 'sharp';
import { brandShareImage, isDefaultShareImage } from '@core/content/brand';
import { mediaSource } from '@core/content/mediaFiles';
import { PATTERN_PATH, withRabbitPattern } from '@core/seo/og-pattern';

/**
 * Imagen para compartir la web (`/og/web.jpg`, la de `site.ogImage`): el elemento
 * `imagen-compartir` de la biblioteca recortado a 1200 × 630 en JPG. La de siempre (la del logo)
 * lleva además el fondo de conejos de la web; una subida desde el panel se sirve sin tocar, y si
 * ya tiene esa medida en JPG, tal cual.
 */
const WIDTH = 1200;
const HEIGHT = 630;

export const GET: APIRoute = async () => {
  const image = await brandShareImage();
  const path = mediaSource(image);
  if (path.includes('..')) throw new Error(`Ruta no válida: "${path}"`);
  const original = await readFile(join(process.cwd(), path));
  if (isDefaultShareImage(image)) {
    const sized = await sharp(original).resize(WIDTH, HEIGHT, { fit: 'cover' }).png().toBuffer();
    const pattern = await readFile(join(process.cwd(), PATTERN_PATH));
    return jpeg(await withRabbitPattern(sized, pattern));
  }
  const meta = await sharp(original).metadata();
  const body =
    meta.format === 'jpeg' && meta.width === WIDTH && meta.height === HEIGHT
      ? original
      : await sharp(original)
          .resize(WIDTH, HEIGHT, { fit: 'cover' })
          .flatten({ background: '#000000' })
          .jpeg({ quality: 85, mozjpeg: true })
          .toBuffer();
  return jpeg(body);
};

const jpeg = (body: Buffer) =>
  new Response(new Uint8Array(body), { headers: { 'Content-Type': 'image/jpeg' } });
