import {
  GITHUB_BRANCH,
  GITHUB_REPO,
  GITHUB_TOKEN,
  VERCEL_ENV,
  VERCEL_GIT_COMMIT_REF,
} from 'astro:env/server';
import { resolveStorageBranch } from './branch';
import { GitHubRepoStorage } from './GitHubRepoStorage';
import type { StorageAdapter } from './types';

export type { MediaKind, StorageAdapter, StoredFile, UploadInput } from './types';
export { resolveStorageBranch } from './branch';
export { GitHubRepoStorage, MEDIA_COMMIT_PREFIX } from './GitHubRepoStorage';
export { MemoryStorage } from './MemoryStorage';
export {
  isAllowedPath,
  MAX_FILE_BYTES,
  MAX_UPLOAD_BYTES,
  MEDIA_RULES,
  UPLOAD_CHUNK_BYTES,
} from './policy';

let override: StorageAdapter | undefined;
let instance: StorageAdapter | null | undefined;

/**
 * Almacén del servidor, creado en el primer uso a partir de `GITHUB_TOKEN`, `GITHUB_REPO` y
 * `GITHUB_BRANCH` (ver `resolveStorageBranch`). `null` si falta configuración o la rama no es
 * segura: la subida responde entonces 503.
 */
export function getStorageAdapter(): StorageAdapter | null {
  if (override) return override;
  if (instance === undefined) {
    instance = null;
    if (GITHUB_TOKEN && GITHUB_REPO) {
      const resolved = resolveStorageBranch({ GITHUB_BRANCH, VERCEL_ENV, VERCEL_GIT_COMMIT_REF });
      if (resolved.branch === null) {
        console.warn(`[storage] ${resolved.reason}`);
      } else {
        instance = new GitHubRepoStorage({
          token: GITHUB_TOKEN,
          repo: GITHUB_REPO,
          branch: resolved.branch,
        });
      }
    }
  }
  return instance;
}

/** Sustituye el almacén (pruebas con `MemoryStorage`). `undefined` lo restablece. */
export function setStorageAdapter(adapter: StorageAdapter | undefined): void {
  override = adapter;
}
