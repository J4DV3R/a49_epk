import { GITHUB_BRANCH, GITHUB_REPO, GITHUB_TOKEN } from 'astro:env/server';
import { GitHubRepoStorage } from './GitHubRepoStorage';
import type { StorageAdapter } from './types';

export type { MediaKind, StorageAdapter, StoredFile, UploadInput } from './types';
export { GitHubRepoStorage, MEDIA_COMMIT_PREFIX } from './GitHubRepoStorage';
export { MemoryStorage } from './MemoryStorage';
export { isAllowedPath, MAX_UPLOAD_BYTES, MEDIA_RULES } from './policy';

let override: StorageAdapter | undefined;
let instance: StorageAdapter | undefined;

/**
 * Almacén del servidor, creado en el primer uso a partir de `GITHUB_TOKEN`, `GITHUB_REPO` y
 * `GITHUB_BRANCH`. `null` si falta configuración: la subida responde entonces 503.
 */
export function getStorageAdapter(): StorageAdapter | null {
  if (override) return override;
  if (!instance && GITHUB_TOKEN && GITHUB_REPO) {
    instance = new GitHubRepoStorage({
      token: GITHUB_TOKEN,
      repo: GITHUB_REPO,
      branch: GITHUB_BRANCH,
    });
  }
  return instance ?? null;
}

/** Sustituye el almacén (pruebas con `MemoryStorage`). `undefined` lo restablece. */
export function setStorageAdapter(adapter: StorageAdapter | undefined): void {
  override = adapter;
}
