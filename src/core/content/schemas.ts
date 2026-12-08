import { z } from 'astro/zod';
import { EVENT_STATUSES } from '@core/domain/concertStatus';
import { isIsoDate, isIsoDateTime } from '@core/domain/dates';
import { SLUG_PATTERN } from '@core/domain/slug';
import { PUBLICATION_STATUSES } from '@core/domain/visibility';
import { localized } from './localized';

/**
 * Esquemas de las semillas (`seeds/*.json`) con los nombres de columna del modelo de datos
 * (diseño §4.6). Validan las semillas y dan los tipos a `ContentService`.
 *
 * Son provisionales: en WP6 cada módulo los sustituye por su `schema.ts`, que refina la base de
 * `drizzle-zod` de su tabla (ADR-0002, R-06). Las columnas que el modelo aún no tiene se marcan
 * con "(nueva)" para pedírselas a C.
 */

const text = z.string().trim().min(1);
const id = z.string().regex(SLUG_PATTERN, 'Minúsculas, números y guiones');
const order = z.number().int().nonnegative();
const status = z.enum(PUBLICATION_STATUSES);
/** Ruta dentro de la web (`/img/…`). */
const sitePath = z.string().regex(/^\/[\w\-./]+$/, 'Ruta dentro de la web, empezando por "/"');
const httpsUrl = z.url({ protocol: /^https$/ });
/** Fecha y hora ISO con zona. */
const isoDateTime = z.string().refine(isIsoDateTime, 'Fecha y hora ISO 8601 con zona');
/** Fecha sola (sin hora conocida) o fecha y hora ISO con zona. */
const dateValue = z
  .string()
  .refine((v) => isIsoDate(v) || isIsoDateTime(v), 'AAAA-MM-DD o fecha y hora ISO con zona');

export const imageVariantSchema = z.object({
  src: sitePath,
  width: z.number().int().positive(),
  height: z.number().int().positive(),
});

/** Imagen con sus variantes (de menor a mayor ancho), su alt y, si consta, su crédito. */
export const mediaSchema = z
  .object({
    id,
    variants: z.array(imageVariantSchema).min(1),
    alt: localized(text),
    credit: localized(text).optional(),
    /** Ajuste de brillo y contraste del retrato en blanco y negro (`--bn` de main) (nueva). */
    bw_filter: text.optional(),
  })
  .refine(
    (m) => m.variants.every((v, i, all) => i === 0 || (all[i - 1]?.width ?? 0) < v.width),
    'Las variantes van de menor a mayor ancho, sin repetir',
  );

export const venueSchema = z.object({
  id,
  name: text,
  city: text,
  /** ISO 3166-1 alfa-2. */
  country: z.string().regex(/^[A-Z]{2}$/),
  /** Solo si consta en una fuente (hoy no consta ninguna). */
  address: text.optional(),
});

export const memberSchema = z.object({
  id,
  slug: id,
  name: text,
  role: localized(text),
  /** Orden de los retratos. */
  order,
  portrait_id: id,
  /** Bio individual: sin ella no hay ficha de miembro (R-04b). */
  bio: localized(text).optional(),
  status,
});

export const concertSchema = z.object({
  id,
  /** (nueva) */
  slug: id,
  /** Nombre del evento en el JSON-LD (nueva). */
  name: localized(text),
  /** Descripción del evento en el JSON-LD (nueva). */
  description: localized(text),
  /** Fecha sola si no se conoce la hora de inicio: nunca la hora de puertas. */
  starts_at: dateValue,
  doors_at: isoDateTime.optional(),
  ends_at: dateValue.optional(),
  venue_id: id,
  /** Organizador publicado (nueva). */
  organizer: text.optional(),
  event_status: z.enum(EVENT_STATUSES),
  poster_id: id.optional(),
  tickets_url: httpsUrl.optional(),
  /** Bandas del cartel, en su orden; la propia banda, con su nombre. */
  lineup: z.array(text).min(1),
  /** Título de la crónica (nueva). */
  report_title: localized(text).optional(),
  report: localized(text).optional(),
  /** Foto de la crónica (nueva). */
  report_image_id: id.optional(),
  status,
});

export const pressSchema = z.object({
  id,
  outlet: text,
  title: text,
  url: httpsUrl,
  /** Cita breve que usa la web, literal. */
  quote: localized(text).optional(),
  /** Concierto del que habla, si es una crónica (nueva). */
  concert_id: id.optional(),
  status,
});

/** Párrafo de una sección. `lead` = texto destacado (`p.lead` de main). */
export const paragraphSchema = z.object({
  /** Para señalar un párrafo concreto (`instrumentos`). */
  key: id.optional(),
  text: localized(text),
  lead: z.boolean().optional(),
});

/**
 * Textos de sección de la web, literales (tabla nueva o filas de `settings`). El salto de línea
 * de un título (`<br>` en main) se guarda como `\n`.
 */
export const sectionSchema = z.object({
  /** Ancla de la sección en main (`banda`, `seis`…). */
  id,
  order,
  title: localized(text),
  paragraphs: z.array(paragraphSchema),
  image_id: id.optional(),
  status,
});

export type ImageVariant = z.infer<typeof imageVariantSchema>;
export type Media = z.infer<typeof mediaSchema>;
export type Venue = z.infer<typeof venueSchema>;
export type Member = z.infer<typeof memberSchema>;
export type Concert = z.infer<typeof concertSchema>;
export type Press = z.infer<typeof pressSchema>;
export type Paragraph = z.infer<typeof paragraphSchema>;
export type Section = z.infer<typeof sectionSchema>;

/** Colecciones de contenido y su esquema. El nombre es el del archivo de semillas. */
export const COLLECTIONS = {
  media: mediaSchema,
  venues: venueSchema,
  members: memberSchema,
  concerts: concertSchema,
  press: pressSchema,
  sections: sectionSchema,
} as const;

export type CollectionName = keyof typeof COLLECTIONS;
