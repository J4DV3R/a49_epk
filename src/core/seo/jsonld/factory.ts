import { site as defaultSite, type SiteConfig } from '@core/config/site';
import type { Locale } from '@core/i18n/locales';
import { assertPublishable } from '../guards';
import type { JsonLdNode } from '../types';
import { breadcrumbList, musicEvent, musicGroup, newsArticle, person, webSite } from './builders';
import type { JsonLdBuilder, JsonLdContext, JsonLdInputs, JsonLdType } from './types';

/**
 * Factory de JSON-LD (RF-40): un único punto que fabrica los nodos de schema.org por tipo.
 * Los módulos traducen sus datos a la entrada del tipo y piden el nodo; los datos de la banda
 * salen siempre de `site.ts`.
 *
 * ```ts
 * const jsonld = new JsonLdFactory({ locale });
 * const nodes = [jsonld.create('MusicGroup', { members, subjectOf, events })];
 * ```
 */

const BUILDERS: { readonly [K in JsonLdType]: JsonLdBuilder<JsonLdInputs[K]> } = {
  WebSite: webSite,
  MusicGroup: musicGroup,
  Person: person,
  MusicEvent: musicEvent,
  NewsArticle: newsArticle,
  BreadcrumbList: breadcrumbList,
};

export const JSONLD_TYPES = Object.keys(BUILDERS) as JsonLdType[];

export interface JsonLdFactoryOptions {
  locale: Locale;
  /** Instante de referencia para los conciertos futuros; por defecto, el del build. */
  now?: Date;
  site?: SiteConfig;
}

export class JsonLdFactory {
  readonly #ctx: JsonLdContext;

  constructor({ locale, now = new Date(), site = defaultSite }: JsonLdFactoryOptions) {
    this.#ctx = { locale, now, site };
  }

  create<K extends JsonLdType>(type: K, input: JsonLdInputs[K]): JsonLdNode {
    const builder = BUILDERS[type] as JsonLdBuilder<JsonLdInputs[K]> | undefined;
    if (!builder) throw new Error(`Tipo de JSON-LD no admitido: ${String(type)}`);
    return builder(input, this.#ctx);
  }
}

export const SCHEMA_CONTEXT = 'https://schema.org';

/** Documento JSON-LD de una página: un nodo suelto o, si hay varios, un `@graph`. */
export function jsonLdDocument(nodes: readonly JsonLdNode[]): Record<string, unknown> | undefined {
  if (nodes.length === 0) return undefined;
  if (nodes.length === 1) return { '@context': SCHEMA_CONTEXT, ...nodes[0] };
  return { '@context': SCHEMA_CONTEXT, '@graph': [...nodes] };
}

/**
 * Texto para `<script type="application/ld+json">`: escapa `<`, `>` y `&` para que ningún dato
 * pueda cerrar el script, y falla si se cuela un correo o "A-49 Sevilla".
 */
export function serializeJsonLd(document: Record<string, unknown>): string {
  const json = JSON.stringify(document);
  assertPublishable(json, 'El JSON-LD');
  return json.replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026');
}
