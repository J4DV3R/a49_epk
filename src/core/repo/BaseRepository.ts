import type { z } from 'astro/zod';
import {
  and,
  asc,
  eq,
  getTableColumns,
  getTableName,
  type InferInsertModel,
  type InferSelectModel,
  type SQL,
} from 'drizzle-orm';
import type { PgColumn, PgInsertValue, PgTable, PgUpdateSetSource } from 'drizzle-orm/pg-core';
import { assertPublishableFields } from '../content/publishable';
import type { PublicationStatus } from '@core/domain/enums';
import type { Id } from '@core/domain/types';
import type { DatabaseProvider } from '../db/client';
import { baseSchemas, CONTENT_BASES } from '../db/zod';
import type { EventBus } from '../events/bus';
import type { DomainEvents } from '../events/types';
import { NotFoundError } from '../http/errors';
import { mapDbError } from './dbErrors';
import type { Repository } from './Repository';

/**
 * CRUD común de las tablas de contenido (Repository + Template Method, diseño 4.4).
 *
 * Los métodos públicos (`create`, `update`, `delete`, `list`, `get`…) fijan el algoritmo y no se
 * sobrescriben. Cada módulo concreta los pasos con los ganchos protegidos:
 * - `parseCreate` / `parseUpdate`: validación (por defecto, las bases de `db/zod.ts`; un
 *   módulo puede pasar su `schema.ts` refinado en `schemas`);
 * - `beforeCreate` / `beforeUpdate` / `beforeDelete`: reglas propias (p. ej., normalizar el slug);
 * - `afterSave` / `afterDelete`: por defecto emiten `content.saved` / `content.deleted`;
 * - `defaultOrder`: orden de los listados.
 *
 * Publicado / borrador: las tablas con columna `status` filtran con `listPublished()` y
 * `getPublished()`; es lo único que lee la web (`DbSource`).
 */
export type TableWithId = PgTable & { id: PgColumn };

export interface ListOptions<Row> {
  /** Solo los registros con ese estado (tablas con `status`). */
  status?: PublicationStatus;
  /** Igualdad por columna (`{ venue_id: 'v1' }`). */
  where?: Partial<Row>;
  limit?: number;
  offset?: number;
}

/** Quién hace el cambio (para eventos y auditoría). */
export interface ChangeContext {
  userId?: Id | null;
}

export interface BaseRepositoryOptions {
  /** Bus al que se emiten `content.saved` / `content.deleted`. */
  events?: EventBus<DomainEvents>;
  /**
   * Esquemas de validación del módulo; por defecto, las bases de `drizzle-zod`. Una modificación
   * trae solo los campos cambiados: `record` valida el registro completo tal como quedaría, para
   * las reglas entre campos.
   */
  schemas?: { insert?: z.ZodType; update?: z.ZodType; record?: z.ZodType };
}

export class BaseRepository<
  TTable extends TableWithId,
  Row extends { id: Id } = InferSelectModel<TTable> & { id: Id },
  Insert = InferInsertModel<TTable>,
> implements Repository<Row> {
  protected readonly table: TTable;
  protected readonly db: DatabaseProvider;
  protected readonly events: EventBus<DomainEvents> | undefined;
  readonly #insertSchema: z.ZodType;
  readonly #updateSchema: z.ZodType;
  readonly #recordSchema: z.ZodType | undefined;
  readonly #columns: Record<string, PgColumn>;

  constructor(table: TTable, db: DatabaseProvider, options: BaseRepositoryOptions = {}) {
    this.table = table;
    this.db = db;
    this.events = options.events;
    const base = CONTENT_BASES.get(table) ?? baseSchemas(table);
    this.#insertSchema = options.schemas?.insert ?? base.insert;
    this.#updateSchema = options.schemas?.update ?? base.update;
    this.#recordSchema = options.schemas?.record;
    this.#columns = getTableColumns(table);
  }

  /** Nombre de la entidad en eventos y auditoría: el de la tabla. */
  get entity(): string {
    return getTableName(this.table);
  }

  /** La tabla distingue publicado y borrador. */
  get hasStatus(): boolean {
    return 'status' in this.#columns;
  }

  // ---------------------------------------------------------------------------
  // Lectura

  async list(options: ListOptions<Row> = {}): Promise<Row[]> {
    const conditions: SQL[] = [];
    if (options.status !== undefined) conditions.push(this.#statusIs(options.status));
    for (const [key, value] of Object.entries(options.where ?? {})) {
      conditions.push(eq(this.#column(key), value));
    }
    let query = this.db()
      .select()
      .from(this.table as PgTable)
      .where(and(...conditions))
      .orderBy(...this.defaultOrder())
      .$dynamic();
    if (options.limit !== undefined) query = query.limit(options.limit);
    if (options.offset !== undefined) query = query.offset(options.offset);
    return (await query) as unknown as Row[];
  }

  /** Lo que se publica en la web (todo, si la tabla no tiene `status`). */
  listPublished(options: Omit<ListOptions<Row>, 'status'> = {}): Promise<Row[]> {
    return this.list({ ...options, ...(this.hasStatus ? { status: 'published' } : {}) });
  }

  async get(id: Id): Promise<Row | null> {
    const [row] = await this.db()
      .select()
      .from(this.table as PgTable)
      .where(eq(this.table.id, id))
      .limit(1);
    return (row as unknown as Row | undefined) ?? null;
  }

  async getPublished(id: Id): Promise<Row | null> {
    const row = await this.get(id);
    if (!row || !this.hasStatus) return row;
    return (row as { status?: unknown }).status === 'published' ? row : null;
  }

  // ---------------------------------------------------------------------------
  // Escritura (Template Method)

  async create(input: unknown, context: ChangeContext = {}): Promise<Row> {
    const data = await this.beforeCreate(this.parseCreate(input), context);
    assertPublishableFields(data);
    const [row] = await this.#run(() =>
      this.db()
        .insert(this.table)
        .values(data as PgInsertValue<TTable>)
        .returning(),
    );
    const created = row as unknown as Row;
    await this.afterSave(created, 'create', context);
    return created;
  }

  async update(id: Id, input: unknown, context: ChangeContext = {}): Promise<Row> {
    const patch = await this.beforeUpdate(id, this.parseUpdate(input), context);
    assertPublishableFields(patch);
    const empty = Object.values(patch).every((value) => value === undefined);
    if (empty || this.#recordSchema) {
      const current = await this.get(id);
      if (!current) throw new NotFoundError();
      // Sin ningún campo no hay nada que guardar (Drizzle no admite un `set` vacío).
      if (empty) return current;
      this.#recordSchema?.parse({ ...current, ...patch });
    }
    const rows = (await this.#run(() =>
      this.db()
        .update(this.table)
        .set(patch as PgUpdateSetSource<TTable>)
        .where(eq(this.table.id, id))
        .returning(),
    )) as unknown as Row[];
    const updated = rows[0];
    if (!updated) throw new NotFoundError();
    await this.afterSave(updated, 'update', context);
    return updated;
  }

  async delete(id: Id, context: ChangeContext = {}): Promise<void> {
    await this.beforeDelete(id, context);
    const deleted = await this.#run(() =>
      this.db().delete(this.table).where(eq(this.table.id, id)).returning({ id: this.table.id }),
    );
    if (deleted.length === 0) throw new NotFoundError();
    await this.afterDelete(id, context);
  }

  // ---------------------------------------------------------------------------
  // Ganchos (los módulos los sobrescriben)

  protected parseCreate(input: unknown): Insert {
    return this.#insertSchema.parse(input) as Insert;
  }

  protected parseUpdate(input: unknown): Partial<Insert> {
    const patch = this.#updateSchema.parse(input) as Partial<Insert> & { id?: unknown };
    // El id no se cambia nunca por una modificación.
    delete patch.id;
    return patch;
  }

  /* eslint-disable @typescript-eslint/no-unused-vars -- firma completa para las subclases */
  protected async beforeCreate(data: Insert, _context: ChangeContext): Promise<Insert> {
    return data;
  }

  protected async beforeUpdate(
    _id: Id,
    patch: Partial<Insert>,
    _context: ChangeContext,
  ): Promise<Partial<Insert>> {
    return patch;
  }

  protected async beforeDelete(_id: Id, _context: ChangeContext): Promise<void> {}
  /* eslint-enable @typescript-eslint/no-unused-vars */

  protected async afterSave(
    row: Row,
    operation: 'create' | 'update',
    context: ChangeContext,
  ): Promise<void> {
    await this.events?.emit('content.saved', {
      entity: this.entity,
      id: row.id,
      operation,
      userId: context.userId ?? null,
    });
  }

  protected async afterDelete(id: Id, context: ChangeContext): Promise<void> {
    await this.events?.emit('content.deleted', {
      entity: this.entity,
      id,
      userId: context.userId ?? null,
    });
  }

  /** Orden de los listados: `sort_order` si existe, después la fecha de alta. */
  protected defaultOrder(): SQL[] {
    const order: SQL[] = [];
    const sortOrder = this.#columns.sort_order;
    const createdAt = this.#columns.created_at;
    if (sortOrder) order.push(asc(sortOrder));
    if (createdAt) order.push(asc(createdAt));
    order.push(asc(this.table.id));
    return order;
  }

  // ---------------------------------------------------------------------------

  #column(key: string): PgColumn {
    const column = this.#columns[key];
    if (!column) throw new Error(`La tabla ${this.entity} no tiene la columna "${key}"`);
    return column;
  }

  #statusIs(status: PublicationStatus): SQL {
    return eq(this.#column('status'), status);
  }

  async #run<T>(query: () => Promise<T>): Promise<T> {
    try {
      return await query();
    } catch (error) {
      throw mapDbError(error);
    }
  }
}
