import type { z } from 'astro/zod';
import type { AstroComponentFactory } from 'astro/runtime/server/index.js';
import type { Localized } from './content/localized';
import type { Action, Role } from './domain/types';
import type { Locale } from './i18n/locales';
import type { Repository } from './repo/Repository';

/**
 * Registro de módulos (patrón Registry / Plugin, diseño 4.3).
 * El núcleo solo genera rutas, menú, portada, sitemap y JSON-LD de los módulos visibles:
 * así "no se enseña lo que no existe" sin condiciones repartidas por el código.
 */

/** `public`: módulo de la web; `admin`: herramienta interna que solo existe en el panel. */
export type Audience = 'public' | 'admin';

/** Contexto con el que se evalúa un módulo (lo amplían los WP que lo necesiten). */
export interface ModuleContext {
  locale: Locale;
}

/** Ruta pública de un módulo con su slug por idioma (sin `en` no se genera en inglés). */
export interface ModuleRoute {
  name: string;
  path: Localized<string>;
}

export interface SitemapEntry {
  path: string;
  lastmod?: Date;
}

/** Nodo JSON-LD (schema.org) que aporta un módulo. */
export type JsonLdNode = { '@type': string } & Record<string, unknown>;

export interface FeedDefinition {
  type: 'rss' | 'ics';
  path: Localized<string>;
}

/** Bloque del módulo en la portada (Composite). */
export interface HomeSection {
  order: number;
  component: AstroComponentFactory;
}

export interface ModuleAdmin {
  label: Localized<string>;
}

export type ModuleEventHandler = (payload: unknown) => void | Promise<void>;

export interface ModuleDefinition<T> {
  key: string;
  audience: Audience;
  /** Posición por defecto en menú y portada; el panel podrá reordenar (RF-44). */
  order: number;
  /** Tipos + validación + formulario. */
  schema: z.ZodType<T>;
  repository: Repository<T>;
  /** Habilitado y con contenido publicado. */
  isVisible(ctx: ModuleContext): Promise<boolean>;
  routes?: readonly ModuleRoute[];
  homeSection?: HomeSection;
  jsonld?(ctx: ModuleContext): Promise<readonly JsonLdNode[]>;
  sitemap?(ctx: ModuleContext): Promise<readonly SitemapEntry[]>;
  feeds?: readonly FeedDefinition[];
  admin?: ModuleAdmin;
  events?: Readonly<Record<string, ModuleEventHandler>>;
  permissions?: Partial<Record<Role, readonly Action[]>>;
}

export type AnyModule = ModuleDefinition<unknown>;

const byOrder = (a: AnyModule, b: AnyModule) => a.order - b.order || a.key.localeCompare(b.key);

export class ModuleRegistry {
  readonly #modules = new Map<string, AnyModule>();

  constructor(definitions: Iterable<AnyModule> = []) {
    for (const definition of definitions) this.register(definition);
  }

  register<T>(definition: ModuleDefinition<T>): this {
    if (this.#modules.has(definition.key)) {
      throw new Error(`Módulo duplicado: "${definition.key}"`);
    }
    this.#modules.set(definition.key, definition as AnyModule);
    return this;
  }

  get(key: string): AnyModule | undefined {
    return this.#modules.get(key);
  }

  /** Módulos ordenados; con `audience`, solo los de ese público. */
  list(audience?: Audience): AnyModule[] {
    return [...this.#modules.values()]
      .filter((m) => audience === undefined || m.audience === audience)
      .sort(byOrder);
  }

  /** Módulos públicos que deben aparecer en la web, en orden. */
  async visible(ctx: ModuleContext): Promise<AnyModule[]> {
    const candidates = this.list('public');
    const flags = await Promise.all(candidates.map((m) => m.isVisible(ctx)));
    return candidates.filter((_, i) => flags[i]);
  }
}
