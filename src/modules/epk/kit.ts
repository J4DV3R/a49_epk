import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createZip } from '@core/files/zip';
import type { EpkFile } from './view';

/**
 * ZIP del kit de prensa (RF-21): los archivos del kit con su nombre de descarga. Se genera en el
 * build leyendo los archivos de `public/` (rutas `/…`) o del repositorio (`src/assets/media/…`).
 */
export async function kitZip(
  files: readonly EpkFile[],
  read: (path: string) => Promise<Uint8Array> = readRepoFile,
): Promise<Uint8Array<ArrayBuffer>> {
  const entries = await Promise.all(
    files.map(async (file) => ({ name: file.filename, data: await read(file.href) })),
  );
  return createZip(entries);
}

async function readRepoFile(path: string): Promise<Uint8Array> {
  const relative = path.startsWith('/') ? `public${path}` : path;
  if (relative.includes('..')) throw new Error(`Ruta no válida en el kit: "${path}"`);
  // El build se ejecuta desde la raíz del repositorio.
  return new Uint8Array(await readFile(join(process.cwd(), relative)));
}
