import type { z } from 'astro/zod';
import type { Localized } from '@core/content/localized';
import type { Action, Role } from '@core/domain/types';
import type { Locale } from '@core/i18n/locales';
import type { PageRoute, RouteParams } from '@core/i18n/routes';
import type { Repository } from '@core/repo/Repository';
import type { JsonLdNode } from '@core/seo/types';

/**
 * Registro de módulos (patrón Registry / Plugin, diseño 4.3).
 * El núcleo solo genera rutas, menú, portada, sitemap y JSON-LD de los módulos visibles:
 * así "no se enseña lo que no existe" sin condiciones repartidas por el código.
 * Los módulos se descubren por carpeta (`src/modules/index.ts`); nadie edita un archivo común.
 */

/** `public`: módulo de la web; `admin`: herramienta interna que solo existe en el panel. */
export type Audience = 'public' | 'admin';

/** Clave de módulo: se usa en URL (`/api/admin/[module]`), en `settings` y como nombre de carpeta. */
export const MODULE_KEY_PATTERN = /^[a-z][a-z0-9-]*$/;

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

/**
 * Feed del módulo. Con `render`, lo genera la ruta genérica `src/pages/[...feed].ts` en los
 * idiomas con ruta y solo mientras el módulo sea visible (sin noticias no hay RSS). Sin
 * `render`, el módulo sirve el feed con su propia página (`conciertos.ics.ts`).
 */
export interface FeedDefinition {
  type: 'rss' | 'ics';
  /** Ruta sin barra inicial ni prefijo de idioma (`noticias/rss.xml`, `news/rss.xml`). */
  path: Localized<string>;
  render?(ctx: ModuleContext): Promise<string>;
}

/** Props que recibe el componente de portada de un módulo. */
export interface HomeSectionProps {
  locale: Locale;
}

/**
 * Componente de Astro de la sección (`import HomeSection from './components/HomeSection.astro'`).
 * Tipo propio y estructural, para no depender de tipos internos de Astro: lo cumple cualquier
 * componente cuyas `Props` acepten `HomeSectionProps`.
 */
export type HomeSectionComponent = (props: HomeSectionProps) => unknown;

/**
 * Bloque del módulo en la portada (Composite), entre el logo y el cierre. La vista se carga al
 * generar la portada (`load`), como las páginas, para que el `index.ts` no importe Astro. Si el
 * bloque no tiene nada que mostrar, el componente no pinta nada.
 */
export interface HomeSection {
  order: number;
  load: () => Promise<{ default: HomeSectionComponent }>;
}

/** Props que recibe la vista de una página de módulo (`components/Page*.astro`, `Detail*.astro`). */
export interface ModulePageProps {
  locale: Locale;
  /** Ruta ya rellena de la página en ese idioma (`/conciertos/fun-club-2026-12-04/`). */
  path: string;
  /** Datos propios de la página (por ejemplo, el concierto de una ficha). */
  data?: unknown;
}

/** Vista de página: como `HomeSectionComponent`, tipo estructural para no depender de Astro. */
export type ModulePageComponent = (props: ModulePageProps) => unknown;

/**
 * Página pública de un módulo (WP13). La vista se carga al generar la página (`load`), así el
 * `index.ts` del módulo no importa componentes de Astro (lo usan también la API y los tests).
 */
export interface ModulePage {
  route: PageRoute;
  params?: RouteParams;
  load: () => Promise<{ default: ModulePageComponent }>;
  data?: unknown;
  /**
   * Entrada del menú y del pie (clave de texto `ui.nav.*`). Solo la llevan las páginas
   * principales del módulo, no las fichas.
   */
  nav?: `ui.nav.${string}`;
}

export interface ModuleAdminAction {
  key: string;
  label: Localized<string>;
  endpoint: string;
  method?: 'GET' | 'POST';
  adminOnly?: boolean;
  download?: boolean;
}

export interface ModuleAdmin {
  label: Localized<string>;
  /** Campos omitidos en el formulario genérico del panel (además de id/fechas). */
  omit?: readonly string[];
  /** Acciones adicionales declaradas por el módulo (exportar, enviar avisos…). */
  actions?: readonly ModuleAdminAction[];
}

export type ModuleEventHandler = (payload: unknown) => void | Promise<void>;

export interface ModuleDefinition<T> {
  /** Igual que el nombre de su carpeta en `src/modules/`. Ver `MODULE_KEY_PATTERN`. */
  key: string;
  audience: Audience;
  /** Posición por defecto en menú y portada; la de `settings` tiene prioridad (RF-44). */
  order: number;
  /** Tipos + validación + formulario. */
  schema: z.ZodType<T>;
  repository: Repository<T>;
  /** Con contenido publicado (y las capacidades que necesite). La activación la aplica el registro. */
  isVisible(ctx: ModuleContext): Promise<boolean>;
  routes?: readonly ModuleRoute[];
  homeSection?: HomeSection;
  /** Páginas públicas del módulo en un idioma; solo se generan si el módulo es visible. */
  pages?(ctx: ModuleContext): Promise<readonly ModulePage[]>;
  jsonld?(ctx: ModuleContext): Promise<readonly JsonLdNode[]>;
  sitemap?(ctx: ModuleContext): Promise<readonly SitemapEntry[]>;
  feeds?: readonly FeedDefinition[];
  admin?: ModuleAdmin;
  events?: Readonly<Record<string, ModuleEventHandler>>;
  permissions?: Partial<Record<Role, readonly Action[]>>;
}

export type AnyModule = ModuleDefinition<unknown>;

/** Ayuda de tipos para el `index.ts` de cada módulo: `export default defineModule({ … })`. */
export function defineModule<T>(definition: ModuleDefinition<T>): ModuleDefinition<T> {
  return definition;
}

/** Activación y orden de un módulo (RF-44). */
export interface ModuleSettings {
  enabled: boolean;
  order: number;
}

/**
 * De dónde salen la activación y el orden. Las preferencias que falten (o no sean válidas)
 * toman el valor del código: activo y con el `order` de la definición.
 */
export interface ModuleSettingsSource {
  load(): Promise<Readonly<Record<string, Partial<ModuleSettings>>>>;
}

/** Fuente por defecto: todo activo y en el orden del código. WP3/WP7 la sustituyen por `settings`. */
export const codeSettings: ModuleSettingsSource = { load: async () => ({}) };

export function resolveSettings(
  module: AnyModule,
  saved: Partial<ModuleSettings> = {},
): ModuleSettings {
  return {
    enabled: typeof saved.enabled === 'boolean' ? saved.enabled : true,
    order:
      typeof saved.order === 'number' && Number.isFinite(saved.order) ? saved.order : module.order,
  };
}

/** Exportaciones del `index.ts` de un módulo, tal como las devuelve `import.meta.glob`. */
export type ModuleExports = { default?: unknown };

function isModuleDefinition(value: unknown): value is AnyModule {
  if (typeof value !== 'object' || value === null) return false;
  const m = value as Partial<Record<keyof AnyModule, unknown>>;
  return typeof m.key === 'string' && typeof m.isVisible === 'function';
}

/**
 * Definiciones a partir de `import.meta.glob('./*\/index.ts', { eager: true })`.
 * Cada `index.ts` exporta por defecto su definición y su carpeta se llama como su clave.
 */
export function discoverModules(found: Readonly<Record<string, ModuleExports>>): AnyModule[] {
  return Object.entries(found).map(([path, exports]) => {
    const folder = path.split('/').at(-2);
    const definition = exports.default;
    if (!isModuleDefinition(definition)) {
      throw new Error(`${path} debe exportar por defecto su ModuleDefinition (defineModule)`);
    }
    if (definition.key !== folder) {
      throw new Error(`La clave "${definition.key}" no coincide con su carpeta "${folder}"`);
    }
    return definition;
  });
}

function assertValid(definition: AnyModule): void {
  const { key, order } = definition;
  if (typeof key !== 'string' || !MODULE_KEY_PATTERN.test(key)) {
    throw new Error(
      `Clave de módulo no válida: ${JSON.stringify(key)} (minúsculas, números y guiones; empieza por letra)`,
    );
  }
  if (!Number.isFinite(order)) {
    throw new Error(`El orden del módulo "${key}" debe ser un número finito`);
  }
}

const byKey = (a: AnyModule, b: AnyModule) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0);

export interface ModuleRegistryOptions {
  settings?: ModuleSettingsSource;
}

export class ModuleRegistry {
  readonly #modules = new Map<string, AnyModule>();
  readonly #settings: ModuleSettingsSource;

  constructor(
    definitions: Iterable<AnyModule> = [],
    { settings = codeSettings }: ModuleRegistryOptions = {},
  ) {
    this.#settings = settings;
    for (const definition of definitions) this.register(definition);
  }

  register<T>(definition: ModuleDefinition<T>): this {
    // El patrón solo admite minúsculas, así que "Concerts" no puede convivir con "concerts".
    assertValid(definition);
    if (this.#modules.has(definition.key)) {
      throw new Error(`Módulo duplicado: "${definition.key}"`);
    }
    this.#modules.set(definition.key, definition);
    return this;
  }

  get(key: string): AnyModule | undefined {
    return this.#modules.get(key);
  }

  /** Todos los módulos (también los desactivados) en el orden del código; con `audience`, solo los de ese público. */
  list(audience?: Audience): AnyModule[] {
    return [...this.#modules.values()]
      .filter((m) => audience === undefined || m.audience === audience)
      .sort((a, b) => a.order - b.order || byKey(a, b));
  }

  /** Módulos activos según `settings`, en su orden efectivo. */
  async arranged(audience?: Audience): Promise<AnyModule[]> {
    const saved = await this.#settings.load();
    return this.list(audience)
      .map((module) => ({ module, settings: resolveSettings(module, saved[module.key]) }))
      .filter(({ settings }) => settings.enabled)
      .sort((a, b) => a.settings.order - b.settings.order || byKey(a.module, b.module))
      .map(({ module }) => module);
  }

  /** Módulos públicos que deben aparecer en la web: activos y con `isVisible`, en orden. */
  async visible(ctx: ModuleContext): Promise<AnyModule[]> {
    const candidates = await this.arranged('public');
    const flags = await Promise.all(candidates.map((m) => m.isVisible(ctx)));
    return candidates.filter((_, i) => flags[i]);
  }
}
