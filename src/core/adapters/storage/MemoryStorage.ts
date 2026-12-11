import { ConflictError, NotFoundError } from '../../http/errors';
import { assertAllowedPath, planUpload, type PlanOptions } from './policy';
import type { StorageAdapter, StoredFile, UploadInput } from './types';

/** Almacén local en memoria para pruebas y desarrollo, con las mismas reglas que el real. */
export class MemoryStorage implements StorageAdapter {
  readonly files = new Map<string, Uint8Array>();

  constructor(private readonly options: { now?: () => Date; newId?: PlanOptions['newId'] } = {}) {}

  async put(input: UploadInput): Promise<StoredFile> {
    const plan = planUpload(input, { now: this.options.now?.(), newId: this.options.newId });
    if (this.files.has(plan.path)) throw new ConflictError();
    this.files.set(plan.path, new Uint8Array(input.data));
    return plan;
  }

  async replace(input: UploadInput, previous: string | null): Promise<StoredFile> {
    if (previous !== null) assertAllowedPath(previous);
    const stored = await this.put(input);
    if (previous !== null) this.files.delete(previous);
    return stored;
  }

  async read(path: string): Promise<Uint8Array> {
    assertAllowedPath(path);
    const data = this.files.get(path);
    if (!data) throw new NotFoundError();
    return data;
  }

  async delete(path: string): Promise<void> {
    assertAllowedPath(path);
    if (!this.files.delete(path)) throw new NotFoundError();
  }
}
