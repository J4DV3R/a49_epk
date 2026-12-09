import { describe, expect, it, vi } from 'vitest';
import {
  checkPdfUpload,
  MAX_IMAGE_UPLOAD_BYTES,
  MAX_PDF_UPLOAD_BYTES,
  prepareImageForUpload,
  scaledDimensions,
  type ImageResizeDeps,
} from './imageResize';

describe('WP7 · reducción de imágenes y límite de PDF antes de subir', () => {
  it('mantiene sin cambios las imágenes por debajo del umbral', async () => {
    const small = new File([new Uint8Array(500_000)], 'cartel.webp', { type: 'image/webp' });
    const deps: ImageResizeDeps = {
      decode: vi.fn(async () => ({ width: 1200, height: 1600 })),
      encode: vi.fn(),
    };

    const result = await prepareImageForUpload(small, { deps });
    expect(result.resized).toBe(false);
    expect(result.file).toBe(small);
    expect(result.width).toBe(1200);
    expect(result.height).toBe(1600);
    expect(deps.encode).not.toHaveBeenCalled();
  });

  it('reduce una imagen de 10 MB por debajo de ~4 MB antes de enviarla al servidor', async () => {
    const huge = new File([new Uint8Array(10_000_000)], 'camara-hd.png', { type: 'image/png' });
    const close = vi.fn();

    const deps: ImageResizeDeps = {
      decode: vi.fn(async () => ({ width: 6000, height: 4000, close })),
      encode: vi.fn(async (_img, w, _h, mime, quality) => {
        // Simula que el primer paso sigue por encima de 3,9 MB y el segundo ya cabe
        const size = w > 2000 || quality > 0.82 ? 4_600_000 : 2_100_000;
        return new Blob([new Uint8Array(size)], { type: mime });
      }),
    };

    const result = await prepareImageForUpload(huge, { deps });
    expect(result.resized).toBe(true);
    expect(result.originalSize).toBe(10_000_000);
    expect(result.finalSize).toBeLessThanOrEqual(MAX_IMAGE_UPLOAD_BYTES);
    expect(result.width).toBeLessThanOrEqual(1920);
    expect(result.file.name).toBe('camara-hd.jpg');
    expect(close).toHaveBeenCalledTimes(1);
  });

  it('calcula dimensiones manteniendo la relación de aspecto y avisa con PDFs > 4,5 MB', () => {
    expect(scaledDimensions(4000, 3000, 2000)).toEqual({ width: 2000, height: 1500 });
    expect(scaledDimensions(800, 600, 1920)).toEqual({ width: 800, height: 600 });

    expect(checkPdfUpload({ size: 2_000_000 })).toEqual({
      ok: true,
      overLimit: false,
      sizeBytes: 2_000_000,
    });
    expect(checkPdfUpload({ size: MAX_PDF_UPLOAD_BYTES + 1 })).toEqual({
      ok: false,
      overLimit: true,
      sizeBytes: MAX_PDF_UPLOAD_BYTES + 1,
    });
  });
});
