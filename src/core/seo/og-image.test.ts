import { readFileSync, writeFileSync } from 'node:fs';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { concertOgImage, OG_HEIGHT, OG_WIDTH } from './og-image';

const publicFile = (path: string) =>
  readFileSync(new URL(`../../../public${path}`, import.meta.url));

describe('imagen OG por concierto', () => {
  it('es un JPEG de 1200×630 con el cartel enmarcado en rojo y el fondo negro', async () => {
    const out = await concertOgImage(
      publicFile('/img/cartel-funclub-1000.webp'),
      publicFile('/img/logo-1080.webp'),
    );
    if (process.env.OG_PREVIEW) writeFileSync(process.env.OG_PREVIEW, out);
    const meta = await sharp(out).metadata();
    expect([meta.format, meta.width, meta.height]).toEqual(['jpeg', OG_WIDTH, OG_HEIGHT]);
    expect(out.length).toBeLessThan(300_000);

    const { data, info } = await sharp(out).raw().toBuffer({ resolveWithObject: true });
    const pixel = (x: number, y: number) => {
      const i = (y * info.width + x) * info.channels;
      return [data[i], data[i + 1], data[i + 2]] as [number, number, number];
    };
    // Esquina: negro. Borde superior del marco del cartel (x = 80 + algo, y = 41): rojo.
    expect(pixel(5, 5).every((c) => c < 20)).toBe(true);
    const [r, g, b] = pixel(150, 41);
    expect(r).toBeGreaterThan(200);
    expect(g + b).toBeLessThan(80);
  });
});
