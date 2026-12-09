import type { EventBus } from './bus';
import type { DeployHook } from './deployHook';
import type { DomainEvents } from './types';

/**
 * Publicación automática (RF-34) con el límite de R-09: como mucho una publicación cada 60 s,
 * con la marca `settings.last_publish_at`. Sin debounce: lo que se guarda dentro de la ventana
 * queda como "cambios sin publicar" (`last_change_at > last_publish_at`) hasta que alguien
 * pulse "Publicar ahora" o llegue el cron diario.
 */
export const PUBLISH_MIN_INTERVAL_MS = 60_000;

export interface PublishState {
  lastPublishAt: Date | null;
  lastChangeAt: Date | null;
}

export type AcquireResult =
  { acquired: true; previous: Date | null } | { acquired: false; lastPublishAt: Date };

/** Dónde se guardan las marcas (la fila de `settings`: `SettingsRepository`). */
export interface PublishStateStore {
  read(): Promise<PublishState>;
  markChanged(at: Date): Promise<void>;
  /** Reserva la publicación si la última fue hace al menos `minIntervalMs`. Atómico. */
  tryAcquire(at: Date, minIntervalMs: number): Promise<AcquireResult>;
  /** Deshace una reserva propia (si el deploy hook falla), para poder reintentar. */
  release(acquiredAt: Date, previous: Date | null): Promise<void>;
  /** Anota una publicación hecha por otra vía (un commit `media:` que despliega). */
  recordPublished(at: Date): Promise<void>;
}

export type PublishResult =
  | { status: 'published'; at: Date }
  | { status: 'throttled'; retryAfterSeconds: number }
  | { status: 'failed' };

export interface PublishStatus extends PublishState {
  pendingChanges: boolean;
  /** Primer instante en que se puede volver a publicar (o `null` si ya se puede). */
  nextPublishAt: Date | null;
}

export interface PublishServiceOptions {
  store: PublishStateStore;
  hook: DeployHook;
  minIntervalMs?: number;
  now?: () => Date;
  log?: (message: string, error?: unknown) => void;
}

export class PublishService {
  readonly #store: PublishStateStore;
  readonly #hook: DeployHook;
  readonly #minIntervalMs: number;
  readonly #now: () => Date;
  readonly #log: (message: string, error?: unknown) => void;

  constructor({
    store,
    hook,
    minIntervalMs = PUBLISH_MIN_INTERVAL_MS,
    now = () => new Date(),
    log = (message, error) => console.error(message, error ?? ''),
  }: PublishServiceOptions) {
    this.#store = store;
    this.#hook = hook;
    this.#minIntervalMs = minIntervalMs;
    this.#now = now;
    this.#log = log;
  }

  markChanged(): Promise<void> {
    return this.#store.markChanged(this.#now());
  }

  /** Lanza el deploy hook si se puede; si no, dice cuánto falta. */
  async publish(): Promise<PublishResult> {
    const at = this.#now();
    const lock = await this.#store.tryAcquire(at, this.#minIntervalMs);
    if (!lock.acquired) {
      const remaining = lock.lastPublishAt.getTime() + this.#minIntervalMs - at.getTime();
      return { status: 'throttled', retryAfterSeconds: Math.max(1, Math.ceil(remaining / 1000)) };
    }
    try {
      await this.#hook.trigger();
      return { status: 'published', at };
    } catch (error) {
      this.#log('[publish] falló el deploy hook', error);
      await this.#store.release(at, lock.previous);
      return { status: 'failed' };
    }
  }

  /** Un commit de media despliega la web: cuenta como publicación y abre la ventana de 60 s. */
  recordCommitPublication(): Promise<void> {
    return this.#store.recordPublished(this.#now());
  }

  async status(): Promise<PublishStatus> {
    const state = await this.#store.read();
    const now = this.#now().getTime();
    const next = state.lastPublishAt ? state.lastPublishAt.getTime() + this.#minIntervalMs : 0;
    return {
      ...state,
      pendingChanges:
        state.lastChangeAt !== null &&
        (state.lastPublishAt === null || state.lastChangeAt > state.lastPublishAt),
      nextPublishAt: next > now ? new Date(next) : null,
    };
  }
}

/**
 * Suscriptores de publicación:
 * - `content.saved` / `content.deleted` → marca el cambio y pide publicar;
 * - `publish.requested` → publica (con el límite);
 * - `media.committed` → anota la publicación que hace el propio commit.
 */
export function subscribePublishing(
  bus: EventBus<DomainEvents>,
  service: PublishService,
): () => void {
  const onChange = async ({ userId }: { userId?: string | null }) => {
    await service.markChanged();
    await bus.emit('publish.requested', { reason: 'content', userId });
  };
  const unsubscribers = [
    bus.on('content.saved', onChange),
    bus.on('content.deleted', onChange),
    bus.on('publish.requested', async () => {
      await service.publish();
    }),
    bus.on('media.committed', () => service.recordCommitPublication()),
  ];
  return () => unsubscribers.forEach((unsubscribe) => unsubscribe());
}
