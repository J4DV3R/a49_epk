import type { SiteConfig } from '@core/config/site';
import type { DateValue } from '@core/domain/dates';
import type { Locale } from '@core/i18n/locales';
import type { JsonLdNode } from '../types';

/**
 * Entradas de los builders de JSON-LD. Son interfaces propias: cada módulo traduce sus datos a
 * ellas (`jsonld.ts` del módulo), de modo que los builders no dependen del modelo de datos.
 * Los textos llegan ya en el idioma de la página; las rutas, dentro de la web (`/img/…`).
 * Los datos de la banda (nombre, redes, descripción…) no se pasan: salen de `site.ts`.
 */

export interface JsonLdContext {
  site: SiteConfig;
  locale: Locale;
  /** Instante de referencia para decidir qué conciertos son futuros (`offers`). */
  now: Date;
}

export interface PersonInput {
  name: string;
  /** Ficha del miembro, si existe. */
  path?: string | undefined;
  image?: string | undefined;
  /** Bio individual, si existe. */
  description?: string | undefined;
}

/** Mención de prensa (`subjectOf` de la banda). */
export interface CreativeWorkInput {
  headline: string;
  url: string;
  publisher: string;
  datePublished?: DateValue | undefined;
}

export interface PlaceInput {
  name: string;
  locality: string;
  /** Código ISO 3166-1 alfa-2 (`ES`). */
  country: string;
  region?: string | undefined;
  streetAddress?: string | undefined;
  postalCode?: string | undefined;
}

export interface OfferInput {
  name?: string | undefined;
  price?: string | undefined;
  /** ISO 4217; por defecto, EUR. */
  currency?: string | undefined;
  url?: string | undefined;
}

export const EVENT_STATUSES = [
  'EventScheduled',
  'EventCancelled',
  'EventPostponed',
  'EventRescheduled',
  'EventMovedOnline',
] as const;
export type EventStatus = (typeof EVENT_STATUSES)[number];

export interface MusicEventInput {
  name: string;
  description?: string | undefined;
  /** Cartel. */
  image?: string | undefined;
  /** Ficha del concierto, si existe. */
  path?: string | undefined;
  /** Fecha sola si no se conoce la hora de inicio; nunca la hora de puertas. */
  startDate: DateValue;
  doorTime?: DateValue | undefined;
  endDate?: DateValue | undefined;
  eventStatus?: EventStatus | undefined;
  location: PlaceInput;
  organizer?: string | undefined;
  /** Bandas del cartel en su orden. La banda se reconoce por su nombre y se enlaza por `@id`. */
  performers: readonly string[];
  /** Precios. Solo se publican si el concierto es futuro. */
  offers?: readonly OfferInput[] | undefined;
  /** Entradas. Solo se publica si el concierto es futuro. */
  ticketsUrl?: string | undefined;
}

export interface MusicGroupInput {
  members?: readonly PersonInput[] | undefined;
  subjectOf?: readonly CreativeWorkInput[] | undefined;
  events?: readonly MusicEventInput[] | undefined;
}

/** El sitio web: todo sale de `site.ts`. */
export type WebSiteInput = Record<string, never>;

export interface NewsArticleInput {
  headline: string;
  description?: string | undefined;
  path: string;
  images?: readonly string[] | undefined;
  datePublished: DateValue;
  dateModified?: DateValue | undefined;
}

export interface BreadcrumbItemInput {
  name: string;
  path: string;
}

export interface BreadcrumbListInput {
  items: readonly BreadcrumbItemInput[];
}

/** Entrada de cada tipo que fabrica `JsonLdFactory`. */
export interface JsonLdInputs {
  WebSite: WebSiteInput;
  MusicGroup: MusicGroupInput;
  Person: PersonInput;
  MusicEvent: MusicEventInput;
  NewsArticle: NewsArticleInput;
  BreadcrumbList: BreadcrumbListInput;
}

export type JsonLdType = keyof JsonLdInputs;

export type JsonLdBuilder<I> = (input: I, ctx: JsonLdContext) => JsonLdNode;
