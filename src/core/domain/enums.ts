/**
 * Valores enumerados del modelo, en un solo sitio (ADR-0003 §3). Sin dependencias: los importan
 * los `pgEnum` de `src/core/db/schema` (por ruta relativa, porque drizzle-kit carga el esquema
 * fuera de Astro), los esquemas de contenido y el dominio (`visibility.ts`, `concertStatus.ts`).
 */

/** Estado de publicación: solo lo publicado llega a la web. */
export const PUBLICATION_STATUSES = ['draft', 'published'] as const;
export type PublicationStatus = (typeof PUBLICATION_STATUSES)[number];

/**
 * Estado de un concierto (`concerts.event_status`). El builder de JSON-LD lo traduce a
 * `https://schema.org/EventScheduled`, `…EventCancelled`, etc.
 */
export const EVENT_STATUSES = [
  'scheduled',
  'cancelled',
  'postponed',
  'rescheduled',
  'moved_online',
] as const;
export type EventStatus = (typeof EVENT_STATUSES)[number];

/** Tipo de archivo de `media`. */
export const MEDIA_KINDS = ['image', 'document'] as const;
export type MediaKind = (typeof MEDIA_KINDS)[number];
