import { sql } from 'drizzle-orm';
import {
  check,
  date,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  smallint,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import type { Localized } from '../../content/localized';
import { EVENT_STATUSES, MEDIA_KINDS, PUBLICATION_STATUSES } from '../../domain/enums';
import type { ModuleSettings } from '../../modules';

/**
 * Tablas de contenido (diseño 4.6). Son la única fuente del modelo (ADR-0002, R-06): de ellas
 * salen los tipos (`$inferSelect`) y las bases Zod (`../zod.ts`) que refinan los `schema.ts`
 * de los módulos.
 *
 * Convención: la propiedad de TypeScript se llama igual que la columna (`starts_at`), para
 * que el modelo, las semillas de WP2 y los formularios usen un único nombre por campo.
 * Los campos `{ es, en }` son JSONB con el tipo `Localized`.
 *
 * Solo importa de `drizzle-orm` y tipos con ruta relativa: drizzle-kit carga este archivo
 * fuera de Astro (sin alias ni módulos `astro:*`).
 */

// ---------------------------------------------------------------------------
// Columnas comunes

/** Identificador de texto: UUID por defecto, o el que traigan las semillas. */
const id = () =>
  text('id')
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID());

const instant = (name: string) => timestamp(name, { withTimezone: true, mode: 'date' });

const timestamps = {
  created_at: instant('created_at').notNull().defaultNow(),
  updated_at: instant('updated_at')
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
};

/** Campo `{ es, en }`. */
const localized = <T = string>(name: string) => jsonb(name).$type<Localized<T>>();

// Los valores de los enums se definen una vez en `domain/enums.ts` (ADR-0003 §3).

/** Publicado o borrador: solo lo publicado llega a la web (y a `DbSource`). */
export const contentStatus = pgEnum('content_status', PUBLICATION_STATUSES);

const status = () => contentStatus('status').notNull().default('draft');

/** Posición manual dentro de su listado. */
const sortOrder = () => integer('sort_order').notNull().default(0);

// ---------------------------------------------------------------------------
// Ajustes del sitio (una sola fila)

export const settings = pgTable(
  'settings',
  {
    id: smallint('id').primaryKey().default(1),
    /** Activación y orden de los módulos guardados desde el panel (RF-44). */
    modules: jsonb('modules')
      .$type<Record<string, Partial<ModuleSettings>>>()
      .notNull()
      .default({}),
    /** Última publicación (deploy hook o commit de media). Límite: una cada 60 s (R-09). */
    last_publish_at: instant('last_publish_at'),
    /** Último cambio de contenido; si es posterior a `last_publish_at`, hay cambios sin publicar. */
    last_change_at: instant('last_change_at'),
    updated_at: timestamps.updated_at,
  },
  (t) => [check('settings_singleton', sql`${t.id} = 1`)],
);

// ---------------------------------------------------------------------------
// Media: archivos del repositorio (ADR-0002 §1.2) y sus metadatos

export const mediaKind = pgEnum('media_kind', MEDIA_KINDS);

/** Variante ya generada de una imagen (`public/img/…`), de menor a mayor ancho. */
export interface MediaVariant {
  path: string;
  width: number;
  height: number;
  /** La misma variante en AVIF (mismas medidas), para fotos con mucho grano. */
  avif?: string;
}

export const media = pgTable('media', {
  id: id(),
  kind: mediaKind('kind').notNull(),
  /**
   * Ruta en el repositorio: `src/assets/media/…`, `public/media/docs/…` o una imagen de
   * `public/img/` (la original o su variante más grande, ADR-0003).
   */
  path: text('path').notNull().unique(),
  content_type: text('content_type').notNull(),
  size: integer('size'),
  width: integer('width'),
  height: integer('height'),
  alt: localized('alt'),
  credit: text('credit'),
  /** Ajuste de brillo y contraste del retrato en blanco y negro (`--bn` de la web actual). */
  bw_filter: text('bw_filter'),
  /**
   * Variantes que ya existen (solo las imágenes actuales de `public/img/`, ADR-0003). Si es
   * nula, `<Picture>` genera las variantes en el build. Las subidas nuevas no la usan.
   */
  variants: jsonb('variants').$type<MediaVariant[]>(),
  ...timestamps,
});

// ---------------------------------------------------------------------------
// Banda

export const members = pgTable('members', {
  id: id(),
  slug: text('slug').notNull().unique(),
  name: text('name').notNull(),
  role: localized('role').notNull(),
  /** Sin bio individual no hay ficha (R-04b). */
  bio: localized('bio'),
  photo_id: text('photo_id').references(() => media.id, { onDelete: 'set null' }),
  /** Usuario de Instagram, sin `@` (AMP-1): enlace bajo el retrato y `sameAs` de la persona. */
  instagram: text('instagram'),
  sort_order: sortOrder(),
  status: status(),
  ...timestamps,
});

// ---------------------------------------------------------------------------
// Conciertos

export const venues = pgTable('venues', {
  id: id(),
  name: text('name').notNull(),
  city: text('city').notNull(),
  /** Sin dirección no se muestra mapa (R-19). */
  address: text('address'),
  map_url: text('map_url'),
  /** ISO 3166-1 alfa-2. */
  country: text('country').notNull().default('ES'),
  ...timestamps,
});

export const galleries = pgTable('galleries', {
  id: id(),
  slug: text('slug').notNull().unique(),
  title: localized('title').notNull(),
  description: localized('description'),
  /** Día de la sesión o del concierto (hora de Madrid). */
  date: date('date', { mode: 'string' }),
  cover_id: text('cover_id').references(() => media.id, { onDelete: 'set null' }),
  sort_order: sortOrder(),
  status: status(),
  ...timestamps,
});

export const galleryItems = pgTable(
  'gallery_items',
  {
    id: id(),
    gallery_id: text('gallery_id')
      .notNull()
      .references(() => galleries.id, { onDelete: 'cascade' }),
    media_id: text('media_id')
      .notNull()
      .references(() => media.id, { onDelete: 'cascade' }),
    position: integer('position').notNull().default(0),
    caption: localized('caption'),
    ...timestamps,
  },
  (t) => [
    uniqueIndex('gallery_items_gallery_media').on(t.gallery_id, t.media_id),
    index('gallery_items_gallery_position').on(t.gallery_id, t.position),
  ],
);

/** Estado del concierto; el JSON-LD lo traduce a `EventStatusType` de schema.org. */
export const eventStatus = pgEnum('event_status', EVENT_STATUSES);

export const concerts = pgTable(
  'concerts',
  {
    id: id(),
    slug: text('slug').notNull().unique(),
    /** Día del concierto en Europe/Madrid. Es lo único seguro: sin hora de inicio, `startDate` va solo con la fecha (ADR-0002 §5). */
    date: date('date', { mode: 'string' }).notNull(),
    starts_at: instant('starts_at'),
    doors_at: instant('doors_at'),
    ends_at: instant('ends_at'),
    venue_id: text('venue_id')
      .notNull()
      .references(() => venues.id, { onDelete: 'restrict' }),
    /** Nombre del evento (JSON-LD `name`). */
    name: localized('name').notNull(),
    /** Descripción del evento (JSON-LD `description`). */
    description: localized('description'),
    /** Organizador, si alguna fuente lo da. */
    organizer: text('organizer'),
    event_status: eventStatus('event_status').notNull().default('scheduled'),
    poster_id: text('poster_id').references(() => media.id, { onDelete: 'set null' }),
    tickets_url: text('tickets_url'),
    /** Precios en céntimos de euro. No se muestran en los conciertos pasados (R-19). */
    price_online_cents: integer('price_online_cents'),
    price_door_cents: integer('price_door_cents'),
    /** Bandas del cartel, en su orden (A-49 incluida). */
    lineup: jsonb('lineup').$type<string[]>().notNull().default([]),
    setlist: jsonb('setlist').$type<string[]>(),
    /** Crónica. */
    /** Crónica: título, texto y foto. */
    report_title: localized('report_title'),
    report: localized('report'),
    report_image_id: text('report_image_id').references(() => media.id, { onDelete: 'set null' }),
    gallery_id: text('gallery_id').references(() => galleries.id, { onDelete: 'set null' }),
    status: status(),
    ...timestamps,
  },
  (t) => [index('concerts_date').on(t.date)],
);

// ---------------------------------------------------------------------------
// Noticias, prensa y EPK

export const posts = pgTable(
  'posts',
  {
    id: id(),
    slug: text('slug').notNull().unique(),
    title: localized('title').notNull(),
    excerpt: localized('excerpt'),
    body: localized('body').notNull(),
    cover_id: text('cover_id').references(() => media.id, { onDelete: 'set null' }),
    published_at: instant('published_at'),
    status: status(),
    ...timestamps,
  },
  (t) => [index('posts_published_at').on(t.published_at)],
);

export const press = pgTable('press', {
  id: id(),
  outlet: text('outlet').notNull(),
  /** Título y subtítulo tal como los publica el medio. */
  title: text('title').notNull(),
  subtitle: text('subtitle'),
  author: text('author'),
  published_on: date('published_on', { mode: 'string' }),
  url: text('url').notNull(),
  /** Cita breve. */
  quote: localized('quote'),
  /** Concierto del que habla (la crónica enlaza a la reseña). */
  concert_id: text('concert_id').references(() => concerts.id, { onDelete: 'set null' }),
  /** Foto que acompaña a la mención en `/prensa` (una de la banda que aparezca en el artículo). */
  photo_id: text('photo_id').references(() => media.id, { onDelete: 'set null' }),
  sort_order: sortOrder(),
  status: status(),
  ...timestamps,
});

// ---------------------------------------------------------------------------
// Textos de sección

/** Párrafo de una sección de texto. `lead`: texto destacado. */
export interface SectionParagraph {
  /** Para señalar un párrafo concreto (p. ej., `instrumentos`). */
  key?: string;
  text: Localized<string>;
  lead?: boolean;
}

/**
 * Textos de las secciones de la web (`banda`, `seis`…), literales y por orden. El `id` es el
 * ancla de la sección. El salto de línea de un título se guarda como "\n".
 */
export const sections = pgTable('sections', {
  id: id(),
  sort_order: sortOrder(),
  title: localized('title').notNull(),
  paragraphs: jsonb('paragraphs').$type<SectionParagraph[]>().notNull().default([]),
  image_id: text('image_id').references(() => media.id, { onDelete: 'set null' }),
  status: status(),
  ...timestamps,
});

// ---------------------------------------------------------------------------
// EPK

export const epkAssetKind = pgEnum('epk_asset_kind', [
  'rider',
  'stage_plot',
  'hospitality',
  'dossier',
  'photo',
  'logo',
]);

export const epkAssets = pgTable('epk_assets', {
  id: id(),
  kind: epkAssetKind('kind').notNull(),
  title: localized('title').notNull(),
  media_id: text('media_id')
    .notNull()
    .references(() => media.id, { onDelete: 'restrict' }),
  version: text('version'),
  /** Fecha de la versión. */
  issued_on: date('issued_on', { mode: 'string' }),
  sort_order: sortOrder(),
  /** Solo los documentos aprobados por la banda se publican (RF-22). */
  status: status(),
  ...timestamps,
});
