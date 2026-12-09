import { z } from 'astro/zod';
import { and, eq, isNull, lte, or, sql } from 'drizzle-orm';
import type { ModuleSettings, ModuleSettingsSource } from '@core/modules';
import type { DatabaseProvider } from '../db/client';
import { settings } from '../db/schema';
import type { AcquireResult, PublishState, PublishStateStore } from '../events/publish';

/**
 * La fila única de `settings`: activación y orden de los módulos (RF-44) y marcas de
 * publicación (R-09). Todas las escrituras son sentencias atómicas, sin transacciones.
 */
const SETTINGS_ID = 1;

const moduleSettingsSchema = z.record(
  z.string(),
  z.object({ enabled: z.boolean().optional(), order: z.number().optional() }),
);

export class SettingsRepository implements ModuleSettingsSource, PublishStateStore {
  #ensured = false;

  constructor(private readonly db: DatabaseProvider) {}

  /** Crea la fila si no existe (idempotente). */
  async #ensure(): Promise<void> {
    if (this.#ensured) return;
    await this.db().insert(settings).values({ id: SETTINGS_ID }).onConflictDoNothing();
    this.#ensured = true;
  }

  async #row() {
    await this.#ensure();
    const [row] = await this.db().select().from(settings).where(eq(settings.id, SETTINGS_ID));
    if (!row) throw new Error('settings: falta la fila única');
    return row;
  }

  // ---------------------------------------------------------------------------
  // Módulos (RF-44)

  /** Preferencias guardadas; las que no son válidas se ignoran (vale lo del código). */
  async load(): Promise<Readonly<Record<string, Partial<ModuleSettings>>>> {
    const { modules } = await this.#row();
    const parsed = moduleSettingsSchema.safeParse(modules);
    return parsed.success ? parsed.data : {};
  }

  async saveModuleSettings(modules: Record<string, Partial<ModuleSettings>>): Promise<void> {
    const value = moduleSettingsSchema.parse(modules);
    await this.#ensure();
    await this.db().update(settings).set({ modules: value }).where(eq(settings.id, SETTINGS_ID));
  }

  // ---------------------------------------------------------------------------
  // Publicación (R-09)

  async read(): Promise<PublishState> {
    const row = await this.#row();
    return { lastPublishAt: row.last_publish_at, lastChangeAt: row.last_change_at };
  }

  async markChanged(at: Date): Promise<void> {
    await this.#ensure();
    await this.db()
      .update(settings)
      .set({ last_change_at: at })
      .where(eq(settings.id, SETTINGS_ID));
  }

  async tryAcquire(at: Date, minIntervalMs: number): Promise<AcquireResult> {
    const { lastPublishAt: previous } = await this.read();
    const cutoff = new Date(at.getTime() - minIntervalMs);
    const updated = await this.db()
      .update(settings)
      .set({ last_publish_at: at })
      .where(
        and(
          eq(settings.id, SETTINGS_ID),
          or(isNull(settings.last_publish_at), lte(settings.last_publish_at, cutoff)),
        ),
      )
      .returning({ id: settings.id });
    if (updated.length === 1) return { acquired: true, previous };
    const { lastPublishAt } = await this.read();
    return { acquired: false, lastPublishAt: lastPublishAt ?? at };
  }

  async release(acquiredAt: Date, previous: Date | null): Promise<void> {
    await this.db()
      .update(settings)
      .set({ last_publish_at: previous })
      .where(and(eq(settings.id, SETTINGS_ID), eq(settings.last_publish_at, acquiredAt)));
  }

  async recordPublished(at: Date): Promise<void> {
    await this.#ensure();
    const value = sql`greatest(coalesce(${settings.last_publish_at}, ${at.toISOString()}::timestamptz), ${at.toISOString()}::timestamptz)`;
    await this.db()
      .update(settings)
      .set({ last_publish_at: value })
      .where(eq(settings.id, SETTINGS_ID));
  }
}
