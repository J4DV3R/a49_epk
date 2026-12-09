import type { AnyModule } from '@core/modules';
import { isDomainEventName, type DomainEvents } from './types';

/**
 * Bus de eventos en proceso (Observer). En una función serverless no hay "después": `emit`
 * espera a todos los suscriptores, en el orden en que se suscribieron. Un suscriptor que falla
 * no impide que se ejecuten los demás; su error queda en el log y en el resultado.
 */
export type EventHandler<P> = (payload: P) => void | Promise<void>;

export interface EmitResult {
  handled: number;
  errors: unknown[];
}

export class EventBus<Events extends object = DomainEvents> {
  readonly #handlers = new Map<keyof Events, EventHandler<never>[]>();

  constructor(
    private readonly log: (message: string, error: unknown) => void = (message, error) =>
      console.error(message, error),
  ) {}

  /** Se suscribe y devuelve la función para darse de baja. */
  on<K extends keyof Events>(type: K, handler: EventHandler<Events[K]>): () => void {
    const list = this.#handlers.get(type) ?? [];
    list.push(handler as EventHandler<never>);
    this.#handlers.set(type, list);
    return () => this.off(type, handler);
  }

  off<K extends keyof Events>(type: K, handler: EventHandler<Events[K]>): void {
    const list = this.#handlers.get(type);
    if (!list) return;
    const index = list.indexOf(handler as EventHandler<never>);
    if (index >= 0) list.splice(index, 1);
  }

  listenerCount(type: keyof Events): number {
    return this.#handlers.get(type)?.length ?? 0;
  }

  async emit<K extends keyof Events>(type: K, payload: Events[K]): Promise<EmitResult> {
    const handlers = [...(this.#handlers.get(type) ?? [])] as EventHandler<Events[K]>[];
    const errors: unknown[] = [];
    for (const handler of handlers) {
      try {
        await handler(payload);
      } catch (error) {
        errors.push(error);
        this.log(`[events] falló un suscriptor de "${String(type)}"`, error);
      }
    }
    return { handled: handlers.length, errors };
  }
}

/**
 * Suscribe los `events` que declara cada módulo (`ModuleDefinition.events`). Un nombre de
 * evento que no existe es un error de programación y se avisa al arrancar.
 */
export function subscribeModuleEvents(
  bus: EventBus<DomainEvents>,
  modules: readonly AnyModule[],
): () => void {
  const unsubscribers: (() => void)[] = [];
  for (const module of modules) {
    for (const [type, handler] of Object.entries(module.events ?? {})) {
      if (!isDomainEventName(type)) {
        throw new Error(`El módulo "${module.key}" se suscribe a un evento desconocido: "${type}"`);
      }
      unsubscribers.push(bus.on(type, handler));
    }
  }
  return () => unsubscribers.forEach((unsubscribe) => unsubscribe());
}
