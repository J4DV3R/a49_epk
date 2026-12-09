import sharp from 'sharp';
import { OG_HEIGHT, OG_WIDTH } from './og-size';

export { OG_HEIGHT, OG_WIDTH };

/**
 * Imagen OG por concierto (RF-41), generada en el build: 1200×630 en JPEG sobre el negro de la
 * web, con el cartel enmarcado en rojo a la izquierda y el logo a la derecha. No lleva texto:
 * el título, la fecha y la sala ya van en `og:title` y `og:description`, y así no depende de
 * las fuentes instaladas en la máquina del build.
 */

const BACKGROUND = '#000000';
const FRAME = '#fd0604';
const FRAME_WIDTH = 3;
const MARGIN = 40;
const LOGO_SIZE = 480;

export async function concertOgImage(poster: Buffer, logo: Buffer): Promise<Buffer> {
  const posterHeight = OG_HEIGHT - 2 * MARGIN - 2 * FRAME_WIDTH;
  const posterImage = await sharp(poster)
    .resize({ height: posterHeight, fit: 'inside' })
    .extend({
      top: FRAME_WIDTH,
      bottom: FRAME_WIDTH,
      left: FRAME_WIDTH,
      right: FRAME_WIDTH,
      background: FRAME,
    })
    .png()
    .toBuffer();
  const { width: posterWidth = 0 } = await sharp(posterImage).metadata();
  const posterLeft = MARGIN * 2;
  const logoImage = await sharp(logo)
    .resize(LOGO_SIZE, LOGO_SIZE, { fit: 'contain', background: BACKGROUND })
    .png()
    .toBuffer();
  const rightStart = posterLeft + posterWidth;
  const logoLeft = Math.round(rightStart + (OG_WIDTH - rightStart - LOGO_SIZE) / 2);

  return sharp({
    create: { width: OG_WIDTH, height: OG_HEIGHT, channels: 3, background: BACKGROUND },
  })
    .composite([
      { input: posterImage, left: posterLeft, top: MARGIN },
      { input: logoImage, left: logoLeft, top: Math.round((OG_HEIGHT - LOGO_SIZE) / 2) },
    ])
    .jpeg({ quality: 82, mozjpeg: true })
    .toBuffer();
}
