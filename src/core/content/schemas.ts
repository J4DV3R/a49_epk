import { z } from 'astro/zod';
import { calendarDate, isIsoDate, isIsoDateTime } from '@core/domain/dates';
import { EVENT_STATUSES, MEDIA_KINDS, PUBLICATION_STATUSES } from '@core/domain/enums';
import { SLUG_PATTERN } from '@core/domain/slug';
import { localized } from './localized';

/**
 * Esquemas de las semillas (`seeds/*.json`) con los nombres finales del modelo (ADR-0003 §2):
 * cada campo se llama igual que su columna en `src/core/db/schema/content.ts`. Son estrictos,
 * como el `db:seed` de WP3: un campo que sobra o que falta hace fallar la carga. No llevan
 * `created_at` ni `updated_at`, que pone la base de datos.
 *
 * Son provisionales (ADR-0003 §4): en WP6 se borran y cada módulo refina en su `schema.ts` la base
 * de `drizzle-zod` de su tabla.
 */

const text = z.string().trim().min(1);
const id = z.string().regex(SLUG_PATTERN, 'Minúsculas, números y guiones');
const sortOrder = z.number().int().nonnegative();
const status = z.enum(PUBLICATION_STATUSES);
const dimension = z.number().int().positive();
/** Archivo de la web (`/img/…`). */
const sitePath = z.string().regex(/^\/(?!\/)[\w\-./]+$/, 'Ruta dentro de la web, con una "/"');
const httpsUrl = z.url({ protocol: /^https$/ });
/** Día en Europe/Madrid. */
const isoDate = z.string().refine(isIsoDate, 'Fecha AAAA-MM-DD');
/** Instante: fecha y hora ISO 8601 con su desfase. */
const instant = z.string().refine(isIsoDateTime, 'Fecha y hora ISO 8601 con desfase');

export const mediaVariantSchema = z.strictObject({
  path: sitePath,
  width: dimension,
  height: dimension,
});

/**
 * Archivo de `media`. Para las imágenes actuales de `public/img/`: `path`, `width` y `height` son
 * los de la variante más grande, y `variants` las lista todas de menor a mayor ancho (ADR-0003).
 */
export const mediaSchema = z
  .strictObject({
    id,
    kind: z.enum(MEDIA_KINDS),
    path: sitePath,
    content_type: z.string().regex(/^[a-z]+\/[\w.+-]+$/, 'Tipo MIME'),
    size: z.number().int().positive().optional(),
    width: dimension.optional(),
    height: dimension.optional(),
    alt: localized(text).optional(),
    /** Crédito del autor, en texto simple (no localizado). */
    credit: text.optional(),
    /** Ajuste de brillo y contraste del retrato en blanco y negro (`--bn` de main). */
    bw_filter: text.optional(),
    variants: z.array(mediaVariantSchema).min(1).optional(),
  })
  .superRefine((m, ctx) => {
    if (m.kind === 'image') {
      for (const field of ['width', 'height', 'alt'] as const) {
        if (m[field] === undefined) {
          ctx.addIssue({ code: 'custom', path: [field], message: 'Una imagen lo necesita' });
        }
      }
    }
    if (!m.variants) return;
    if (!m.variants.every((v, i, all) => i === 0 || (all[i - 1]?.width ?? 0) < v.width)) {
      ctx.addIssue({
        code: 'custom',
        path: ['variants'],
        message: 'Las variantes van de menor a mayor ancho, sin repetir',
      });
    }
    const largest = m.variants.at(-1);
    if (largest?.path !== m.path || largest.width !== m.width || largest.height !== m.height) {
      ctx.addIssue({
        code: 'custom',
        path: ['path'],
        message: '`path`, `width` y `height` deben ser los de la variante más grande',
      });
    }
  });

export const venueSchema = z.strictObject({
  id,
  name: text,
  city: text,
  /** Solo si consta en una fuente (hoy no consta ninguna). */
  address: text.optional(),
  map_url: httpsUrl.optional(),
  /** ISO 3166-1 alfa-2. */
  country: z.string().regex(/^[A-Z]{2}$/),
});

export const memberSchema = z.strictObject({
  id,
  slug: id,
  name: text,
  role: localized(text),
  /** Bio individual: sin ella no hay ficha de miembro (R-04b). */
  bio: localized(text).optional(),
  photo_id: id.optional(),
  /** Orden de los retratos. */
  sort_order: sortOrder,
  status,
});

/**
 * Concierto. `date` es el día en Madrid y es obligatorio; `starts_at` es `null` si no se conoce la
 * hora de inicio (nunca la de puertas). JSON-LD: `startDate = starts_at ?? date`,
 * `endDate = ends_at ?? date`, `doorTime = doors_at`.
 */
export const concertSchema = z
  .strictObject({
    id,
    slug: id,
    date: isoDate,
    starts_at: instant.nullable(),
    doors_at: instant.optional(),
    ends_at: instant.optional(),
    venue_id: id,
    /** Nombre del evento en el JSON-LD. */
    name: localized(text),
    /** Descripción del evento en el JSON-LD. */
    description: localized(text).optional(),
    /** Organizador, si alguna fuente lo da. */
    organizer: text.optional(),
    event_status: z.enum(EVENT_STATUSES),
    poster_id: id.optional(),
    tickets_url: httpsUrl.optional(),
    /** Precios en céntimos de euro; no se muestran en conciertos pasados (R-19). */
    price_online_cents: z.number().int().nonnegative().optional(),
    price_door_cents: z.number().int().nonnegative().optional(),
    /** Bandas del cartel, en su orden; la propia banda, con su nombre. */
    lineup: z.array(text).min(1),
    setlist: z.array(text).optional(),
    /** Crónica: título, texto y foto. */
    report_title: localized(text).optional(),
    report: localized(text).optional(),
    report_image_id: id.optional(),
    gallery_id: id.optional(),
    status,
  })
  .superRefine((c, ctx) => {
    for (const field of ['starts_at', 'doors_at'] as const) {
      const value = c[field];
      if (value && calendarDate(value) !== c.date) {
        ctx.addIssue({
          code: 'custom',
          path: [field],
          message: `No cae el día ${c.date} en Madrid`,
        });
      }
    }
  });

export const pressSchema = z.strictObject({
  id,
  outlet: text,
  /** Título y subtítulo tal como los publica el medio. */
  title: text,
  subtitle: text.optional(),
  author: text.optional(),
  published_on: isoDate.optional(),
  url: httpsUrl,
  /** Cita breve que usa la web, literal. */
  quote: localized(text).optional(),
  /** Concierto del que habla, si es una crónica. */
  concert_id: id.optional(),
  sort_order: sortOrder,
  status,
});

/** Párrafo de una sección. `lead` = texto destacado (`p.lead` de main). */
export const paragraphSchema = z.strictObject({
  /** Para señalar un párrafo concreto (`instrumentos`). */
  key: id.optional(),
  text: localized(text),
  lead: z.boolean().optional(),
});

/**
 * Textos de sección de la web, literales. El salto de línea de un título (`<br>` en main) se
 * guarda como `\n`.
 */
export const sectionSchema = z.strictObject({
  /** Ancla de la sección en main (`banda`, `seis`…). */
  id,
  sort_order: sortOrder,
  title: localized(text),
  paragraphs: z.array(paragraphSchema),
  image_id: id.optional(),
  status,
});

export type MediaVariant = z.infer<typeof mediaVariantSchema>;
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
