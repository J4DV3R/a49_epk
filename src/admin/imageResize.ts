/**
 * Preparación de archivos antes de subirlos desde el navegador (WP7, ADR-0002 §1.2, R-23):
 * - Imágenes: si superan `maxBytes` (por defecto ~3,9 MB), se reducen en canvas (escala +
 *   compresión iterativa) antes de llamar a `POST /api/admin/media`.
 * - PDF: no se pueden recomprimir en el navegador; si pasan de ~4,5 MB se avisa al usuario.
 */
export const MAX_IMAGE_UPLOAD_BYTES = 3_900_000;
export const MAX_PDF_UPLOAD_BYTES = 4_500_000;

export interface PdfUploadCheck {
  ok: boolean;
  overLimit: boolean;
  sizeBytes: number;
}

export function checkPdfUpload(file: { size: number }): PdfUploadCheck {
  const overLimit = file.size > MAX_PDF_UPLOAD_BYTES;
  return { ok: !overLimit, overLimit, sizeBytes: file.size };
}

export interface DecodedRaster {
  width: number;
  height: number;
  close?: () => void;
}

export interface ImageResizeDeps {
  decode: (file: File) => Promise<DecodedRaster>;
  encode: (
    image: DecodedRaster,
    targetWidth: number,
    targetHeight: number,
    mimeType: string,
    quality: number,
  ) => Promise<Blob>;
}

export interface PreparedImage {
  file: File;
  width: number;
  height: number;
  resized: boolean;
  originalSize: number;
  finalSize: number;
}

const DEFAULT_STEPS = [
  { maxDim: 2400, quality: 0.86 },
  { maxDim: 1920, quality: 0.8 },
  { maxDim: 1600, quality: 0.72 },
  { maxDim: 1280, quality: 0.65 },
  { maxDim: 1024, quality: 0.56 },
] as const;

async function browserDecode(file: File): Promise<DecodedRaster & { bitmap: ImageBitmap }> {
  const bitmap = await createImageBitmap(file);
  return {
    width: bitmap.width,
    height: bitmap.height,
    bitmap,
    close: () => bitmap.close(),
  };
}

async function browserEncode(
  image: DecodedRaster,
  targetWidth: number,
  targetHeight: number,
  mimeType: string,
  quality: number,
): Promise<Blob> {
  const bitmap = (image as DecodedRaster & { bitmap?: ImageBitmap }).bitmap;
  if (!bitmap) throw new Error('Imagen no decodificada');
  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D no disponible');
  ctx.drawImage(bitmap, 0, 0, targetWidth, targetHeight);
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('No se pudo exportar la imagen'))),
      mimeType,
      quality,
    );
  });
}

const defaultDeps: ImageResizeDeps = {
  decode: browserDecode,
  encode: browserEncode,
};

function outputFormatFor(inputType: string): { mime: string; ext: string } {
  if (inputType === 'image/webp') return { mime: 'image/webp', ext: 'webp' };
  return { mime: 'image/jpeg', ext: 'jpg' };
}

function renamedFile(originalName: string, ext: string): string {
  const base = originalName.replace(/\.[^.]+$/, '') || 'imagen';
  return `${base}.${ext}`;
}

export function scaledDimensions(
  width: number,
  height: number,
  maxDim: number,
): { width: number; height: number } {
  const longest = Math.max(width, height);
  if (longest <= maxDim) return { width, height };
  const ratio = maxDim / longest;
  return {
    width: Math.max(1, Math.round(width * ratio)),
    height: Math.max(1, Math.round(height * ratio)),
  };
}

export async function prepareImageForUpload(
  file: File,
  {
    maxBytes = MAX_IMAGE_UPLOAD_BYTES,
    deps = defaultDeps,
  }: { maxBytes?: number; deps?: ImageResizeDeps } = {},
): Promise<PreparedImage> {
  const decoded = await deps.decode(file);
  try {
    if (file.size <= maxBytes) {
      return {
        file,
        width: decoded.width,
        height: decoded.height,
        resized: false,
        originalSize: file.size,
        finalSize: file.size,
      };
    }

    const { mime, ext } = outputFormatFor(file.type);
    let bestBlob: Blob | undefined;
    let bestDims = { width: decoded.width, height: decoded.height };

    for (const step of DEFAULT_STEPS) {
      const dims = scaledDimensions(decoded.width, decoded.height, step.maxDim);
      const blob = await deps.encode(decoded, dims.width, dims.height, mime, step.quality);
      bestBlob = blob;
      bestDims = dims;
      if (blob.size <= maxBytes) break;
    }

    if (!bestBlob) throw new Error('No se pudo reducir la imagen');
    const resizedFile = new File([bestBlob], renamedFile(file.name, ext), { type: mime });
    return {
      file: resizedFile,
      width: bestDims.width,
      height: bestDims.height,
      resized: true,
      originalSize: file.size,
      finalSize: resizedFile.size,
    };
  } finally {
    decoded.close?.();
  }
}
