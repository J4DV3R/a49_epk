import { z } from 'astro/zod';
import type { Table } from 'drizzle-orm';
import { createSchemaFactory } from 'drizzle-zod';
import { localized } from '../content/localized';
import {
  altchaUsed,
  concerts,
  epkAssets,
  galleries,
  galleryItems,
  media,
  members,
  posts,
  press,
  rateLimits,
  sections,
  settings,
  venues,
} from './schema';

/**
 * Bases Zod derivadas de las tablas con `drizzle-zod` (ADR-0002, R-06). Los `schema.ts` de los
 * módulos las refinan (límites, mensajes, reglas propias) y son la única fuente de validación y
 * formularios; nadie vuelve a declarar a mano las columnas.
 *
 * - Misma instancia de Zod que `astro/zod`, para poder combinarlas sin conversiones.
 * - Las fechas se convierten desde texto ISO (`coerce.date`), porque llegan así en JSON
 *   (API del panel y semillas).
 * - `drizzle-zod` solo ve "JSON" en las columnas `jsonb`; aquí se concreta su forma: los
 *   campos `{ es, en }` con `localized()` y las listas como listas de texto. La columna sigue
 *   siendo opcional o nula según la tabla.
 */
const factory = createSchemaFactory({ zodInstance: z, coerce: { date: true } });

/** Columnas que pone la base de datos: no se aceptan en una modificación (se descartan). */
const MANAGED_COLUMNS = ['id', 'created_at', 'updated_at'] as const;
type ManagedColumn = (typeof MANAGED_COLUMNS)[number];

/** Esquema de modificación sin `id`, `created_at` ni `updated_at`. */
function forUpdate<S extends z.ZodObject>(schema: S) {
  const mask = Object.fromEntries(
    MANAGED_COLUMNS.filter((key) => key in schema.shape).map((key) => [key, true as const]),
  );
  return schema.omit(mask as never) as unknown as z.ZodObject<Omit<S['shape'], ManagedColumn>>;
}

/** Esquemas de lectura, alta y modificación de una tabla, sin refinar. */
export function baseSchemas<TTable extends Table>(table: TTable) {
  return {
    /** Fila tal como sale de la base de datos. */
    select: factory.createSelectSchema(table),
    /** Alta: las columnas con valor por defecto son opcionales. */
    insert: factory.createInsertSchema(table),
    /** Modificación parcial. */
    update: forUpdate(factory.createUpdateSchema(table)),
  };
}

/** `{ es, en }` estricto: cualquier otra clave (`fr`, una errata…) es un error, no se descarta. */
const localizedText = z.strictObject(localized(z.string()).shape);
const text = () => localizedText;
const textList = () => z.array(z.string());
const moduleSettings = () =>
  z.record(z.string(), z.object({ enabled: z.boolean().optional(), order: z.number().optional() }));

export const settingsBase = {
  select: factory.createSelectSchema(settings, { modules: moduleSettings }),
  insert: factory.createInsertSchema(settings, { modules: moduleSettings }),
  update: forUpdate(factory.createUpdateSchema(settings, { modules: moduleSettings })),
};

/**
 * Variantes de menor a mayor ancho, sin repetir (ADR-0003). Estricto: una clave que no esté aquí
 * es un error, no se descarta (así no se pierde, por ejemplo, la variante `avif` al cargar las
 * semillas).
 */
const mediaVariants = () =>
  z
    .array(
      z.strictObject({
        path: z.string().min(1),
        width: z.number().int().positive(),
        height: z.number().int().positive(),
        /** La misma variante en AVIF (mismas medidas). */
        avif: z.string().min(1).optional(),
      }),
    )
    .min(1)
    .refine(
      (list) => list.every((v, i) => i === 0 || (list[i - 1]?.width ?? 0) < v.width),
      'Las variantes van de menor a mayor ancho, sin repetir',
    );
const mediaRefine = { alt: text, variants: mediaVariants };
export const mediaBase = {
  select: factory.createSelectSchema(media, mediaRefine),
  insert: factory.createInsertSchema(media, mediaRefine),
  update: forUpdate(factory.createUpdateSchema(media, mediaRefine)),
};

export const membersBase = {
  select: factory.createSelectSchema(members, { role: text, bio: text }),
  insert: factory.createInsertSchema(members, { role: text, bio: text }),
  update: forUpdate(factory.createUpdateSchema(members, { role: text, bio: text })),
};

export const venuesBase = baseSchemas(venues);

export const galleriesBase = {
  select: factory.createSelectSchema(galleries, { title: text, description: text }),
  insert: factory.createInsertSchema(galleries, { title: text, description: text }),
  update: forUpdate(factory.createUpdateSchema(galleries, { title: text, description: text })),
};

export const galleryItemsBase = {
  select: factory.createSelectSchema(galleryItems, { caption: text }),
  insert: factory.createInsertSchema(galleryItems, { caption: text }),
  update: forUpdate(factory.createUpdateSchema(galleryItems, { caption: text })),
};

const concertsRefine = {
  name: text,
  description: text,
  report_title: text,
  report: text,
  lineup: textList,
  setlist: textList,
};
export const concertsBase = {
  select: factory.createSelectSchema(concerts, concertsRefine),
  insert: factory.createInsertSchema(concerts, concertsRefine),
  update: forUpdate(factory.createUpdateSchema(concerts, concertsRefine)),
};

const postsRefine = { title: text, excerpt: text, body: text };
export const postsBase = {
  select: factory.createSelectSchema(posts, postsRefine),
  insert: factory.createInsertSchema(posts, postsRefine),
  update: forUpdate(factory.createUpdateSchema(posts, postsRefine)),
};

export const pressBase = {
  select: factory.createSelectSchema(press, { quote: text }),
  insert: factory.createInsertSchema(press, { quote: text }),
  update: forUpdate(factory.createUpdateSchema(press, { quote: text })),
};

const sectionsRefine = {
  title: text,
  paragraphs: () =>
    z.array(
      z.object({ key: z.string().optional(), text: localizedText, lead: z.boolean().optional() }),
    ),
};
export const sectionsBase = {
  select: factory.createSelectSchema(sections, sectionsRefine),
  insert: factory.createInsertSchema(sections, sectionsRefine),
  update: forUpdate(factory.createUpdateSchema(sections, sectionsRefine)),
};

export const epkAssetsBase = {
  select: factory.createSelectSchema(epkAssets, { title: text }),
  insert: factory.createInsertSchema(epkAssets, { title: text }),
  update: forUpdate(factory.createUpdateSchema(epkAssets, { title: text })),
};

export const rateLimitsBase = baseSchemas(rateLimits);
export const altchaUsedBase = baseSchemas(altchaUsed);

/** Bases de las tablas de contenido, por tabla: las usa `BaseRepository` por defecto. */
export const CONTENT_BASES: ReadonlyMap<Table, { insert: z.ZodType; update: z.ZodType }> = new Map<
  Table,
  { insert: z.ZodType; update: z.ZodType }
>([
  [settings, settingsBase],
  [media, mediaBase],
  [members, membersBase],
  [venues, venuesBase],
  [galleries, galleriesBase],
  [galleryItems, galleryItemsBase],
  [concerts, concertsBase],
  [posts, postsBase],
  [press, pressBase],
  [sections, sectionsBase],
  [epkAssets, epkAssetsBase],
]);
