import type { DatabaseProvider } from '../../db/client';
import { altchaUsed } from '../../db/schema';
import type { ReplayStore } from './types';

/** Retos usados en la tabla `altcha_used` (se purgan a las 24 h, WP8). */
export class DbReplayStore implements ReplayStore {
  constructor(private readonly db: DatabaseProvider) {}

  async markUsed(id: string, expiresAt: Date): Promise<boolean> {
    const inserted = await this.db()
      .insert(altchaUsed)
      .values({ id, expires_at: expiresAt })
      .onConflictDoNothing()
      .returning({ id: altchaUsed.id });
    return inserted.length === 1;
  }
}

/** Retos usados en memoria (pruebas y desarrollo). Olvida los caducados. */
export class MemoryReplayStore implements ReplayStore {
  readonly #used = new Map<string, number>();

  constructor(private readonly now: () => Date = () => new Date()) {}

  async markUsed(id: string, expiresAt: Date): Promise<boolean> {
    const now = this.now().getTime();
    for (const [key, expires] of this.#used) if (expires < now) this.#used.delete(key);
    if (this.#used.has(id)) return false;
    this.#used.set(id, expiresAt.getTime());
    return true;
  }
}
