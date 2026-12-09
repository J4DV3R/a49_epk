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

  #request(method: 'GET' | 'PUT' | 'DELETE', pathAndQuery: string, body?: string) {
    const [path = '', query] = pathAndQuery.split('?');
    const encoded = path.split('/').map(encodeURIComponent).join('/');
    const url = `${this.#apiUrl}/repos/${this.#repo}/contents/${encoded}${query ? `?${query}` : ''}`;
    return this.#fetch(url, {
      method,
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${this.#token}`,
        'X-GitHub-Api-Version': '2022-11-28',
        'User-Agent': 'a49-web',
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      body,
    });
  }

  #unavailable(action: string, status: number): ServiceUnavailableError {
    this.#log(`[storage] GitHub no pudo ${action} el archivo (HTTP ${status})`);
    return new ServiceUnavailableError();
  }
}
