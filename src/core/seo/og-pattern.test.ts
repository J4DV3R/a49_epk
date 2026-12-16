import { readFileSync } from 'node:fs';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { withRabbitPattern } from './og-pattern';
import { OG_HEIGHT, OG_WIDTH } from './og-size';

const publicFile = (path: string) =>
  readFileSync(new URL(`../../../public${path}`, import.meta.url));

async function pixels(image: Buffer) {
  const { data } = await sharp(image).raw().toBuffer({ resolveWithObject: true });
  return (x: number, y: number) => {
    const i = (y * OG_WIDTH + x) * 3;
    return [data[i] ?? 0, data[i + 1] ?? 0, data[i + 2] ?? 0] as const;
  };
}

/** Negro con un cuadrado blanco hueco en el centro: su interior negro está encerrado. */
async function framedSquare(): Promise<Buffer> {
  const ring = await sharp({
    create: { width: 300, height: 300, channels: 3, background: '#ffffff' },
  })
    .composite([
      {
        input: { create: { width: 260, height: 260, channels: 3, background: '#000000' } },
        left: 20,
        top: 20,
      },
    ])
    .png()
    .toBuffer();
  return sharp({
    create: { width: OG_WIDTH, height: OG_HEIGHT, channels: 3, background: '#000000' },
  })
    .composite([{ input: ring, left: 450, top: 165 }])
    .png()
    .toBuffer();
}

describe('fondo de conejos en las imágenes OG', () => {
  it('pone trazos grises en el negro de fuera y respeta el dibujo y lo que encierra', async () => {
    const out = await withRabbitPattern(
      await framedSquare(),
      publicFile('/img/patron-conejos.webp'),
    );
    const meta = await sharp(out).metadata();
    expect([meta.format, meta.width, meta.height]).toEqual(['jpeg', OG_WIDTH, OG_HEIGHT]);
    const at = await pixels(out);

    let strokes = 0;
    let inside = 0;
    for (let y = 0; y < OG_HEIGHT; y += 3) {
      for (let x = 0; x < OG_WIDTH; x += 3) {
        const [r, g, b] = at(x, y);
        expect(Math.max(r, g, b) - Math.min(r, g, b)).toBeLessThan(16); // solo grises
        const inSquare = x >= 450 && x < 750 && y >= 165 && y < 465;
        const hollow = x >= 500 && x < 700 && y >= 215 && y < 415; // lejos del borde (JPEG)
        if (hollow && r > 30) inside++;
        if (!inSquare && x < 400 && r > 40) strokes++;
      }
    }
    expect(strokes).toBeGreaterThan(100);
    expect(inside).toBe(0);
    expect(at(600, 175)[0]).toBeGreaterThan(200); // el marco blanco sigue blanco
  });

  it('rechaza imágenes que no miden 1200 × 630', async () => {
    const small = await sharp({
      create: { width: 100, height: 100, channels: 3, background: '#000000' },
    })
      .png()
      .toBuffer();
    await expect(
      withRabbitPattern(small, publicFile('/img/patron-conejos.webp')),
    ).rejects.toThrow();
  });
});
