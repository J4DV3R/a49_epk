import sharp from 'sharp';
import { OG_HEIGHT, OG_WIDTH } from './og-size';

/**
 * Fondo de conejos de la web (`public/img/patron-conejos.webp`, el de `body::before`) en las
 * imágenes para compartir. Solo va en el negro que rodea al contenido: lo que está dibujado
 * (logo, cartel) y lo que queda encerrado dentro (el cuerpo negro del conejo del logo) se
 * respeta, con un margen. El gris es el de `--pattern` en modo oscuro.
 */

/** Ruta del patrón desde la raíz del repo (el build corre allí). */
export const PATTERN_PATH = 'public/img/patron-conejos.webp';

const GRAY = 0x5a;
/** Por encima de este valor (en el canal más alto) un píxel es dibujo y no fondo. */
const INK = 60;
/** Margen alrededor del dibujo sin conejos, en píxeles. */
const MARGIN = 10;
const FEATHER = 4;
/** Baldosa a 0,85 de su tamaño en la web (990 × 560) y desplazada para que no corte un conejo en la esquina. */
const TILE_WIDTH = 842;
const TILE_HEIGHT = 476;
const TILE_OFFSET_X = -120;
const TILE_OFFSET_Y = -40;

/** Máximo en una ventana de 2·radio+1 por filas y luego por columnas (dilatación cuadrada). */
function dilate(mask: Uint8Array, width: number, height: number, radius: number): Uint8Array {
  const rows = new Uint8Array(mask.length);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let on = 0;
      for (let k = Math.max(0, x - radius); k <= Math.min(width - 1, x + radius) && !on; k++) {
        on = mask[y * width + k] ?? 0;
      }
      rows[y * width + x] = on;
    }
  }
  const out = new Uint8Array(mask.length);
  for (let x = 0; x < width; x++) {
    for (let y = 0; y < height; y++) {
      let on = 0;
      for (let k = Math.max(0, y - radius); k <= Math.min(height - 1, y + radius) && !on; k++) {
        on = rows[k * width + x] ?? 0;
      }
      out[y * width + x] = on;
    }
  }
  return out;
}

/** 255 en el fondo que se alcanza desde el borde sin cruzar el dibujo; 0 en el resto. */
function background(drawn: Uint8Array, width: number, height: number): Uint8Array {
  const out = new Uint8Array(drawn.length);
  const queue = new Int32Array(drawn.length);
  let head = 0;
  let tail = 0;
  const visit = (i: number) => {
    if (!drawn[i] && !out[i]) {
      out[i] = 255;
      queue[tail++] = i;
    }
  };
  for (let x = 0; x < width; x++) {
    visit(x);
    visit((height - 1) * width + x);
  }
  for (let y = 0; y < height; y++) {
    visit(y * width);
    visit(y * width + width - 1);
  }
  while (head < tail) {
    const i = queue[head++] ?? 0;
    const x = i % width;
    if (x > 0) visit(i - 1);
    if (x < width - 1) visit(i + 1);
    if (i >= width) visit(i - width);
    if (i < drawn.length - width) visit(i + width);
  }
  return out;
}

/** Devuelve la imagen (OG_WIDTH × OG_HEIGHT) en JPEG con los conejos en su fondo negro. */
export async function withRabbitPattern(image: Buffer, pattern: Buffer): Promise<Buffer> {
  const { data: rgb, info } = await sharp(image)
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  if (info.width !== OG_WIDTH || info.height !== OG_HEIGHT) {
    throw new Error(`La imagen OG debe medir ${OG_WIDTH}×${OG_HEIGHT}`);
  }
  const size = OG_WIDTH * OG_HEIGHT;
  const ink = new Uint8Array(size);
  for (let i = 0; i < size; i++) {
    ink[i] = Math.max(rgb[i * 3] ?? 0, rgb[i * 3 + 1] ?? 0, rgb[i * 3 + 2] ?? 0) > INK ? 1 : 0;
  }
  const free = await sharp(
    background(dilate(ink, OG_WIDTH, OG_HEIGHT, MARGIN), OG_WIDTH, OG_HEIGHT),
    {
      raw: { width: OG_WIDTH, height: OG_HEIGHT, channels: 1 },
    },
  )
    .blur(FEATHER)
    .extractChannel(0) // sharp devuelve 3 canales; basta uno
    .raw()
    .toBuffer();

  const tile = await sharp(pattern)
    .resize(TILE_WIDTH, TILE_HEIGHT)
    .ensureAlpha()
    .extractChannel(3)
    .raw()
    .toBuffer();
  const layer = Buffer.alloc(size * 4);
  for (let y = 0; y < OG_HEIGHT; y++) {
    const ty = (((y - TILE_OFFSET_Y) % TILE_HEIGHT) + TILE_HEIGHT) % TILE_HEIGHT;
    for (let x = 0; x < OG_WIDTH; x++) {
      const tx = (((x - TILE_OFFSET_X) % TILE_WIDTH) + TILE_WIDTH) % TILE_WIDTH;
      const i = y * OG_WIDTH + x;
      layer[i * 4] = layer[i * 4 + 1] = layer[i * 4 + 2] = GRAY;
      layer[i * 4 + 3] = Math.round(((tile[ty * TILE_WIDTH + tx] ?? 0) * (free[i] ?? 0)) / 255);
    }
  }

  return sharp(rgb, { raw: { width: OG_WIDTH, height: OG_HEIGHT, channels: 3 } })
    .composite([{ input: layer, raw: { width: OG_WIDTH, height: OG_HEIGHT, channels: 4 } }])
    .jpeg({ quality: 82, mozjpeg: true })
    .toBuffer();
}
