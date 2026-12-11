import { ConflictError, NotFoundError, ServiceUnavailableError } from '../../http/errors';
import { assertAllowedPath, planUpload, type PlanOptions } from './policy';
import type { StorageAdapter, StoredFile, UploadInput } from './types';

/**
 * Archivos del panel en este repositorio (ADR-0002 §1.2) mediante la API de contenidos de
 * GitHub. Cada subida es un commit `media: …` en `GITHUB_BRANCH`. El token es fine-grained,
 * limitado a este repositorio y con `contents: write` (R-24); nunca se escribe en el log.
 *
 * - Solo escribe y borra en las rutas de `policy.ts` (lista blanca de carpetas y extensiones,
 *   tipo real comprobado).
 * - Nunca sobrescribe: se crea sin `sha`, y GitHub rechaza la petición si el archivo ya existe.
 */
export const MEDIA_COMMIT_PREFIX = 'media:';

export interface GitHubRepoStorageOptions {
  token: string;
  /** `propietario/nombre`. */
  repo: string;
  branch: string;
  fetch?: typeof fetch;
  apiUrl?: string;
  now?: () => Date;
  newId?: PlanOptions['newId'];
  log?: (message: string) => void;
}

/** Hasta este tamaño se sube con la API de contenidos; por encima, con la de datos de git. */
export const CONTENTS_API_MAX_BYTES = 10_000_000;

const REPO_PATTERN = /^[A-Za-z0-9-]+\/[A-Za-z0-9._-]+$/;

interface ContentsResponse {
  content?: { path?: string; sha?: string };
  commit?: { sha?: string };
  sha?: string;
}

export class GitHubRepoStorage implements StorageAdapter {
  readonly #token: string;
  readonly #repo: string;
  readonly #branch: string;
  readonly #fetch: typeof fetch;
  readonly #apiUrl: string;
  readonly #now: () => Date;
  readonly #newId: PlanOptions['newId'];
  readonly #log: (message: string) => void;

  constructor(options: GitHubRepoStorageOptions) {
    if (!options.token) throw new Error('GitHubRepoStorage necesita GITHUB_TOKEN.');
    if (!REPO_PATTERN.test(options.repo)) {
      throw new Error('GITHUB_REPO debe tener la forma propietario/nombre.');
    }
    if (!options.branch) throw new Error('GitHubRepoStorage necesita GITHUB_BRANCH.');
    this.#token = options.token;
    this.#repo = options.repo;
    this.#branch = options.branch;
    this.#fetch = options.fetch ?? fetch;
    this.#apiUrl = (options.apiUrl ?? 'https://api.github.com').replace(/\/+$/, '');
    this.#now = options.now ?? (() => new Date());
    this.#newId = options.newId;
    this.#log = options.log ?? ((message) => console.error(message));
  }

  async put(input: UploadInput): Promise<StoredFile> {
    // Los archivos grandes (PDF o fotos en alta del kit) van por la API de datos de git, que
    // admite hasta 100 MB por archivo; el resto, por la de contenidos (una sola petición).
    if (input.data.byteLength > CONTENTS_API_MAX_BYTES) return this.replace(input, null);
    const plan = planUpload(input, { now: this.#now(), newId: this.#newId });
    const body = JSON.stringify({
      message: `${MEDIA_COMMIT_PREFIX} añadir ${plan.path}`,
      content: Buffer.from(input.data).toString('base64'),
      branch: this.#branch,
    });

    let response = await this.#request('PUT', plan.path, body);
    // 409: la rama ha avanzado mientras tanto (otra subida); se reintenta una vez.
    if (response.status === 409) response = await this.#request('PUT', plan.path, body);
    // 422 sin `sha`: el archivo ya existe. Nunca se sobrescribe.
    if (response.status === 422) throw new ConflictError();
    if (response.status !== 201) throw this.#unavailable('subir', response.status);

    const result = (await response.json()) as ContentsResponse;
    return { ...plan, commit: result.commit?.sha };
  }

  /**
   * Sustitución en un solo commit con la API de datos de git: blob nuevo, árbol con el archivo
   * nuevo y sin el anterior, commit y avance de la rama (sin forzar: si la rama avanzó mientras
   * tanto, se repite una vez desde el principio).
   */
  async replace(input: UploadInput, previous: string | null): Promise<StoredFile> {
    if (previous !== null) assertAllowedPath(previous);
    const plan = planUpload(input, { now: this.#now(), newId: this.#newId });
    if (plan.path === previous) throw new ConflictError();

    const exists = await this.#request(
      'GET',
      `${plan.path}?ref=${encodeURIComponent(this.#branch)}`,
    );
    if (exists.status === 200) throw new ConflictError();
    if (exists.status !== 404) throw this.#unavailable('consultar', exists.status);

    const blob = await this.#git<{ sha?: string }>('POST', 'blobs', {
      content: Buffer.from(input.data).toString('base64'),
      encoding: 'base64',
    });
    if (!blob.sha) throw this.#unavailable('subir', 0);

    const message =
      previous === null
        ? `${MEDIA_COMMIT_PREFIX} añadir ${plan.path}`
        : `${MEDIA_COMMIT_PREFIX} sustituir ${previous} por ${plan.path}`;
    for (let attempt = 0; attempt < 2; attempt++) {
      const ref = await this.#git<{ object?: { sha?: string } }>(
        'GET',
        `ref/heads/${encodeURIComponent(this.#branch)}`,
      );
      const head = ref.object?.sha;
      const commit = head
        ? await this.#git<{ tree?: { sha?: string } }>('GET', `commits/${head}`)
        : {};
      if (!head || !commit.tree?.sha) throw this.#unavailable('consultar', 0);

      const tree = await this.#git<{ sha?: string }>('POST', 'trees', {
        base_tree: commit.tree.sha,
        tree: [
          { path: plan.path, mode: '100644', type: 'blob', sha: blob.sha },
          ...(previous !== null
            ? [{ path: previous, mode: '100644', type: 'blob', sha: null }]
            : []),
        ],
      });
      const created = tree.sha
        ? await this.#git<{ sha?: string }>('POST', 'commits', {
            message,
            tree: tree.sha,
            parents: [head],
          })
        : {};
      if (!created.sha) throw this.#unavailable('subir', 0);

      const moved = await this.#gitRaw('PATCH', `refs/heads/${encodeURIComponent(this.#branch)}`, {
        sha: created.sha,
        force: false,
      });
      if (moved.status === 200) return { ...plan, commit: created.sha };
      // 422: la rama avanzó (otra subida); se rehace el commit sobre la nueva cabeza.
      if (moved.status !== 422 && moved.status !== 409)
        throw this.#unavailable('publicar', moved.status);
    }
    throw new ConflictError();
  }

  async delete(path: string): Promise<void> {
    assertAllowedPath(path);
    const current = await this.#request('GET', `${path}?ref=${encodeURIComponent(this.#branch)}`);
    if (current.status === 404) throw new NotFoundError();
    if (current.status !== 200) throw this.#unavailable('consultar', current.status);
    const { sha } = (await current.json()) as ContentsResponse;
    if (!sha) throw this.#unavailable('consultar', current.status);

    const response = await this.#request(
      'DELETE',
      path,
      JSON.stringify({
        message: `${MEDIA_COMMIT_PREFIX} borrar ${path}`,
        sha,
        branch: this.#branch,
      }),
    );
    if (response.status === 404) throw new NotFoundError();
    if (response.status === 409) throw new ConflictError();
    if (response.status !== 200) throw this.#unavailable('borrar', response.status);
  }

  async read(path: string): Promise<Uint8Array> {
    assertAllowedPath(path);
    const response = await this.#request(
      'GET',
      `${path}?ref=${encodeURIComponent(this.#branch)}`,
      undefined,
      'application/vnd.github.raw+json',
    );
    if (response.status === 404) throw new NotFoundError();
    if (response.status !== 200) throw this.#unavailable('leer', response.status);
    return new Uint8Array(await response.arrayBuffer());
  }

  #request(
    method: 'GET' | 'PUT' | 'DELETE',
    pathAndQuery: string,
    body?: string,
    accept = 'application/vnd.github+json',
  ) {
    const [path = '', query] = pathAndQuery.split('?');
    const encoded = path.split('/').map(encodeURIComponent).join('/');
    const url = `${this.#apiUrl}/repos/${this.#repo}/contents/${encoded}${query ? `?${query}` : ''}`;
    return this.#fetch(url, {
      method,
      headers: {
        Accept: accept,
        Authorization: `Bearer ${this.#token}`,
        'X-GitHub-Api-Version': '2022-11-28',
        'User-Agent': 'a49-web',
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      body,
    });
  }

  /** Petición a la API de datos de git (`/repos/:repo/git/…`). */
  #gitRaw(method: 'GET' | 'POST' | 'PATCH', path: string, body?: unknown) {
    return this.#fetch(`${this.#apiUrl}/repos/${this.#repo}/git/${path}`, {
      method,
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${this.#token}`,
        'X-GitHub-Api-Version': '2022-11-28',
        'User-Agent': 'a49-web',
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
  }

  async #git<T>(method: 'GET' | 'POST', path: string, body?: unknown): Promise<T> {
    const response = await this.#gitRaw(method, path, body);
    if (response.status !== 200 && response.status !== 201) {
      throw this.#unavailable(method === 'GET' ? 'consultar' : 'subir', response.status);
    }
    return (await response.json()) as T;
  }

  #unavailable(action: string, status: number): ServiceUnavailableError {
    this.#log(`[storage] GitHub no pudo ${action} el archivo (HTTP ${status})`);
    return new ServiceUnavailableError();
  }
}
