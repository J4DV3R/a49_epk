import type { Id } from '@core/domain/types';

/**
 * Contrato de acceso a datos de un módulo. `BaseRepository` (WP3) lo implementa una vez
 * con el CRUD común y cada módulo concreta sus pasos (Template Method).
 */
export interface Repository<T> {
  list(): Promise<T[]>;
  get(id: Id): Promise<T | null>;
  create(data: T): Promise<T>;
  update(id: Id, data: Partial<T>): Promise<T>;
  delete(id: Id): Promise<void>;
}
