import type { z } from 'astro/zod';
import type { Id } from '@core/domain/types';
import type { ContentSource } from './ContentService';

/** Tiempo que se reutiliza una lectura: más que un build (1-2 min), poco para el servidor. */
export const CONTENT_SNAPSHOT_MS = 5 * 60_000;

/**
 * Instantánea del contenido para el build (Proxy sobre otro `ContentSource`). Cada página
 * consulta las mismas colecciones muchas veces (visibilidad de los módulos, menú, pie, JSON-LD);
 * con la base de datos, cada consulta sería una petición a Neon. Aquí cada colección se lee una
 * vez y todas las páginas del build ven el mismo contenido, aunque alguien guarde algo en el
 * panel mientras se genera la web (ese cambio sale en la publicación siguiente).
 *
 * La lectura caduca a los `ttlMs`, por si una función del servidor llegara a usar la fachada:
 * nunca serviría contenido de más de unos minutos.
 */
export class CachedSource implements ContentSource {
  readonly #lists = new Map<string, Map<z.ZodType, { at: number; items: Promise<unknown[]> }>>();

  constructor(
    private readonly source: ContentSource,
    private readonly ttlMs: number = CONTENT_SNAPSHOT_MS,
    private readonly now: () => number = Date.now,
  ) {}

  async list<T>(collection: string, schema: z.ZodType<T>): Promise<T[]> {
    let bySchema = this.#lists.get(collection);
    if (!bySchema) {
      bySchema = new Map();
      this.#lists.set(collection, bySchema);
    }
    const at = this.now();
    let entry = bySchema.get(schema);
    if (!entry || at - entry.at >= this.ttlMs) {
      entry = { at, items: this.source.list(collection, schema) };
      bySchema.set(schema, entry);
      // Una lectura que falla no se guarda: la siguiente vuelve a intentarlo.
      entry.items.catch(() => bySchema.delete(schema));
    }
    // Copia: quien la recibe puede ordenarla sin cambiar la de los demás.
    return [...((await entry.items) as T[])];
  }

  async get<T>(collection: string, id: Id, schema: z.ZodType<T>): Promise<T | null> {
    const items = await this.list(collection, schema);
    return items.find((item) => (item as { id?: unknown }).id === id) ?? null;
  }
}
