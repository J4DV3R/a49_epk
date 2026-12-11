import sharp from 'sharp';
// Semillas de contenido (WP2): válidas, coherentes entre sí y con fuente en docs/fuentes.md.
// El verificador de contenido revisa cada dato; este test impide que llegue uno sin fuente.
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { isIsoDate, isIsoDateTime, toInstant, toSchemaDate, toZonedIso } from '@core/domain/dates';
import { SEED_TABLES } from '@core/db/seed';
import { EVENT_STATUSES, type EventStatus } from '@core/domain/enums';
import { hasSource, normalizeText, sourceLiterals } from '@core/i18n/approval';
import { isLocale } from '@core/i18n/locales';
import { SCHEMA_EVENT_STATUS } from '@core/seo/jsonld/builders';
import { publishingProblem } from '@core/seo/guards';
import { concertSchema, listConcerts, listVenues, venueSchema } from '@modules/concerts/schema';
import { epkAssetSchema, listEpkAssets } from '@modules/epk/schema';
import { listMembers, memberSchema } from '@modules/members/schema';
import { listPress, pressSchema } from '@modules/press/schema';
import { listMedia, mediaSchema, type Media } from './media';
import { listSections, sectionSchema } from './sections';
import { SEED_FILES } from './SeedSource';

const COLLECTIONS = {
  media: mediaSchema,
  venues: venueSchema,
  members: memberSchema,
  concerts: concertSchema,
  press: pressSchema,
  sections: sectionSchema,
  epk_assets: epkAssetSchema,
} as const;

type CollectionName = keyof typeof COLLECTIONS;

/** Fecha en DD-MM-AAAA, como la muestra la web (`20-05-2026`). */
const dayFirst = (iso: string) => iso.split('-').reverse().join('-');

/** Fecha escrita en español, como aparece en las fuentes (`20 de mayo de 2026`). */
function writtenDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number) as [number, number, number];
  return new Intl.DateTimeFormat('es-ES', { dateStyle: 'long', timeZone: 'UTC' }).format(
    new Date(Date.UTC(y, m - 1, d)),
  );
}

const fuentes = readFileSync(new URL('../../../docs/fuentes.md', import.meta.url), 'utf8');
const literals = sourceLiterals(fuentes);
const publicFile = (path: string) => new URL(`../../../public${path}`, import.meta.url);

/** Texto de un apartado de fuentes.md (`'4'`, `'2.6'`) hasta el siguiente de su nivel o superior. */
function fuentesSection(id: string): string {
  const lines = fuentes.split(/\r?\n/);
  const escaped = id.replace(/\./g, '\\.');
  const start = lines.findIndex((l) => new RegExp(`^#{2,3} ${escaped}(?:\\.|\\s)`).test(l));
  if (start < 0) throw new Error(`fuentes.md no tiene el apartado ${id}`);
  const level = /^#+/.exec(lines[start] as string)?.[0].length ?? 2;
  const end = lines.findIndex((l, i) => i > start && new RegExp(`^#{1,${level}} `).test(l));
  return lines.slice(start, end < 0 ? undefined : end).join('\n');
}

/**
 * Dónde debe estar la fuente de cada colección: su apartado de fuentes.md y no cualquier parte del
 * documento. §1 (banda) da el país; §2.6 la crónica y la cita; §2, §3 y §4 los alt de las fotos.
 */
const SCOPES: Record<CollectionName, readonly string[]> = {
  media: ['2', '3', '4', '6'],
  venues: ['1', '4'],
  members: ['3'],
  concerts: ['4', '2.6'],
  press: ['5', '2.6'],
  sections: ['2'],
  epk_assets: ['6'],
};

/**
 * Campos técnicos, sin fuente que citar: identificadores, slugs, referencias, orden, estado de
 * publicación, tipo y ruta de los archivos y sus medidas. `bw_filter` es el ajuste de cada retrato
 * en main (WEB:406-411, atributo `style`), no un texto. `lead` y `key` marcan el formato de main.
 */
const TECHNICAL = new Set([
  'id',
  'slug',
  'status',
  'sort_order',
  'key',
  'lead',
  'kind',
  'content_type',
  'path',
  'width',
  'height',
  'variants',
  'venue_id',
  'poster_id',
  'photo_id',
  'image_id',
  'report_image_id',
  'concert_id',
  'media_id',
  'bw_filter',
]);

const isLocalized = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' &&
  value !== null &&
  !Array.isArray(value) &&
  Object.keys(value).length > 0 &&
  Object.keys(value).every(isLocale);

const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** La palabra o frase entera (no "ES" dentro de "ESPAÑA" ni "Voz" dentro de "Voznesensk"). */
const containsWord = (scope: string, value: string) =>
  new RegExp(`(?<![\\p{L}\\p{N}])${escapeRegExp(value)}(?![\\p{L}\\p{N}])`, 'u').test(scope);

/** ¿Consta el valor en su apartado? Fechas e instantes, en cualquiera de sus formas escritas. */
function inScope(field: string, value: string, scope: string): boolean {
  if (field === 'event_status' && (EVENT_STATUSES as readonly string[]).includes(value)) {
    return containsWord(scope, SCHEMA_EVENT_STATUS[value as EventStatus]);
  }
  if (isIsoDateTime(value)) {
    // Un instante: su día y su hora local tienen que constar.
    const local = toZonedIso(toInstant(value));
    return inScope('', local.slice(0, 10), scope) && containsWord(scope, local.slice(11, 16));
  }
  if (isIsoDate(value)) {
    // En fuentes.md la fecha puede ir en ISO, en DD-MM-AAAA o escrita ("20 de mayo de 2026").
    return (
      containsWord(scope, value) ||
      scope.includes(dayFirst(value)) ||
      scope.includes(writtenDate(value))
    );
  }
  return containsWord(scope, value);
}

/**
 * Datos sin fuente en su apartado. Los textos localizados deben ser literales de fuentes.md (en
 * inglés, de los textos en inglés de la banda) y estar en el apartado; el resto, escritos en él.
 */
function withoutSource(value: unknown, path: string, scope: string, field = ''): string[] {
  if (value === null || typeof value === 'number' || typeof value === 'boolean') return [];
  if (Array.isArray(value)) {
    return value.flatMap((v, i) => withoutSource(v, `${path}[${i}]`, scope, field));
  }
  if (isLocalized(value)) {
    const normalizedScope = normalizeText(scope);
    return Object.entries(value).flatMap(([locale, text]) =>
      typeof text === 'string' &&
      isLocale(locale) &&
      hasSource(text, literals[locale]) &&
      normalizedScope.includes(normalizeText(text))
        ? []
        : [`${path}.${locale}: ${JSON.stringify(text)}`],
    );
  }
  if (typeof value === 'object') {
    return Object.entries(value).flatMap(([key, v]) =>
      TECHNICAL.has(key) ? [] : withoutSource(v, `${path}.${key}`, scope, key),
    );
  }
  if (typeof value === 'string' && inScope(field, value, scope)) return [];
  return [`${path}: ${String(value)}`];
}

const scopeOf = (collection: CollectionName) => SCOPES[collection].map(fuentesSection).join('\n');

/** Ancho y alto de un JPG (la imagen para compartir). */
async function jpgSize(file: URL): Promise<{ width: number; height: number }> {
  const { width = 0, height = 0 } = await sharp(readFileSync(file)).metadata();
  return { width, height };
}

/** Ancho y alto de un WebP (VP8, VP8L o VP8X) leyendo su cabecera. */
function webpSize(file: URL): { width: number; height: number } {
  const b = readFileSync(file);
  const chunk = b.toString('ascii', 12, 16);
  if (chunk === 'VP8X') return { width: b.readUIntLE(24, 3) + 1, height: b.readUIntLE(27, 3) + 1 };
  if (chunk === 'VP8 ')
    return { width: b.readUInt16LE(26) & 0x3fff, height: b.readUInt16LE(28) & 0x3fff };
  if (chunk === 'VP8L') {
    const bits = b.readUInt32LE(21);
    return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 };
  }
  throw new Error(`No es un WebP conocido: ${file.pathname}`);
}

describe('semillas', () => {
  it('cumplen su esquema y no tienen borradores', async () => {
    const [media, venues, members, concerts, press, sections, epk] = await Promise.all([
      listMedia(),
      listVenues(),
      listMembers(),
      listConcerts(),
      listPress(),
      listSections(),
      listEpkAssets(),
    ]);
    expect([
      media.size,
      venues.size,
      members.length,
      concerts.length,
      press.length,
      sections.length,
      epk.length,
    ]).toEqual([19, 2, 6, 2, 1, 7, 2]);
  });

  it('ids únicos en cada colección', () => {
    for (const [collection, rows] of Object.entries(SEED_FILES)) {
      const ids = (rows as { id: string }[]).map((r) => r.id);
      expect(new Set(ids).size, collection).toBe(ids.length);
    }
  });

  it('miembros en el orden de los retratos y del JSON-LD de main (ADR 0002 §5)', async () => {
    const members = await listMembers();
    expect(members.map((m) => `${m.name} · ${m.role.es}`)).toEqual([
      'Marina · Voz',
      'Javi · Guitarra',
      'Carlos · Guitarra',
      'Jesús · Bajo',
      'Guille · Batería',
      'Nico · Teclado',
    ]);
    expect(members.every((m) => m.bio == null)).toBe(true);
  });

  it('conciertos: día obligatorio, sin hora de inicio, con los precios del cartel y sin entradas', async () => {
    for (const concert of await listConcerts()) {
      expect(concert.date, concert.id).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      // ADR-0003: sin hora de inicio conocida, no hay `starts_at` (nunca la hora de puertas). El
      // `null` de la semilla se lee como "sin valor", igual que una columna vacía de la BD.
      expect(concert.starts_at, concert.id).toBeUndefined();
      expect(concert.doors_at, concert.id).toBeInstanceOf(Date);
      expect(toSchemaDate(concert.doors_at as Date), concert.id).toMatch(
        new RegExp(`^${concert.date}T`),
      );
      expect(concert.tickets_url, concert.id).toBeUndefined();
    }
    // Duda 9 resuelta (USR 2026-12-10): los precios de los carteles se muestran.
    const prices = (await listConcerts()).map((c) => [
      c.id,
      c.price_online_cents,
      c.price_door_cents,
    ]);
    expect(prices).toEqual([
      ['fun-club-2026-12-04', 700, 1000],
      ['malandar-2026-05-01', 600, 800],
    ]);
  });

  it('con los nombres finales de ADR-0003, sin campos de más y válidas con drizzle-zod', () => {
    const tableBases = new Map(SEED_TABLES);
    for (const [collection, rows] of Object.entries(SEED_FILES)) {
      const schema = COLLECTIONS[collection as CollectionName];
      const base = tableBases.get(collection);
      expect(base, `base Drizzle para ${collection}`).toBeDefined();
      for (const row of rows as Record<string, unknown>[]) {
        expect(() => schema.parse(row), `${collection}/${String(row.id)}`).not.toThrow();
        expect(
          () => base?.insert.strict().parse(row),
          `drizzle-zod ${collection}/${String(row.id)}`,
        ).not.toThrow();
        for (const old of ['order', 'portrait_id', 'src', 'prices']) {
          expect(row, `${collection}/${String(row.id)}`).not.toHaveProperty(old);
        }
      }
    }
    const [concert] = SEED_FILES.concerts as Record<string, unknown>[];
    expect(() => COLLECTIONS.concerts.parse({ ...concert, extra: 1 })).toThrow(/extra/);
    expect(() =>
      COLLECTIONS.concerts.parse({ ...concert, event_status: 'EventScheduled' }),
    ).toThrow();
  });

  it('todas las referencias apuntan a registros que existen', async () => {
    const [media, venues, concerts] = await Promise.all([
      listMedia(),
      listVenues(),
      listConcerts(),
    ]);
    const concertIds = new Set(concerts.map((c) => c.id));
    type Ref = readonly [
      owner: string,
      ref: string | null | undefined,
      target: { has(id: string): boolean },
    ];
    const refs: Ref[] = [
      ...(await listMembers()).map((m): Ref => [m.id, m.photo_id, media]),
      ...concerts.flatMap((c): Ref[] => [
        [c.id, c.venue_id, venues],
        [c.id, c.poster_id, media],
        [c.id, c.report_image_id, media],
      ]),
      ...(await listPress()).flatMap((p): Ref[] => [
        [p.id, p.concert_id, concertIds],
        [p.id, p.photo_id, media],
      ]),
      ...(await listSections()).map((s): Ref => [s.id, s.image_id, media]),
      ...(await listEpkAssets()).map((a): Ref => [a.id, a.media_id, media]),
    ];
    for (const [owner, ref, target] of refs) {
      if (ref != null) expect(target.has(ref), `${owner} → ${ref}`).toBe(true);
    }
  });

  it('cada imagen existe en public/ con las medidas declaradas; path único', async () => {
    const all: Media[] = [...(await listMedia()).values()];
    const paths = all.map((m) => m.path);
    expect(new Set(paths).size).toBe(paths.length);
    const media = all.filter((m) => m.kind === 'image');
    for (const m of media) {
      expect(m.kind, m.id).toBe('image');
      expect(m.content_type, m.id).toBe(m.path.endsWith('.jpg') ? 'image/jpeg' : 'image/webp');
      const files = [
        { path: m.path, width: m.width ?? 0, height: m.height ?? 0 },
        ...(m.variants ?? []),
      ];
      for (const { path, width, height } of files) {
        const file = publicFile(path);
        expect(existsSync(file), `${m.id}: ${path}`).toBe(true);
        expect(path.endsWith('.jpg') ? await jpgSize(file) : webpSize(file), path).toEqual({
          width,
          height,
        });
      }
      // Variantes AVIF: existen, son AVIF y tienen el mismo ancho (el alto puede redondear ±1).
      for (const { avif, width, height } of m.variants ?? []) {
        if (!avif) continue;
        const meta = await sharp(readFileSync(publicFile(avif))).metadata();
        expect(meta.format, avif).toBe('heif');
        expect(meta.width, avif).toBe(width);
        expect(Math.abs((meta.height ?? 0) - height), avif).toBeLessThanOrEqual(1);
      }
    }
  });

  it('cada documento existe en public/media/docs con su tipo y tamaño, y sin el correo', async () => {
    const docs = [...(await listMedia()).values()].filter((m) => m.kind === 'document');
    expect(docs.map((d) => d.id)).toEqual(['rider-tecnico', 'dossier']);
    for (const doc of docs) {
      expect(doc.path, doc.id).toMatch(/^\/media\/docs\/[a-z0-9-]+\.pdf$/);
      expect(doc.content_type, doc.id).toBe('application/pdf');
      const file = publicFile(doc.path);
      const bytes = readFileSync(file);
      expect(bytes.subarray(0, 5).toString('latin1'), doc.id).toBe('%PDF-');
      expect(bytes.length, doc.id).toBe(doc.size);
      // Duda 19 de fuentes.md: el correo no se publica dentro de los PDF.
      expect(bytes.includes('@gmail.com'), doc.id).toBe(false);
      expect(bytes.includes('a49rockband'), doc.id).toBe(false);
    }
  });

  it('el control de fuentes detecta un dato inventado o fuera de su apartado', () => {
    expect(
      withoutSource(
        {
          id: 'x',
          city: 'Villa Inventada',
          name: { es: 'Nos vemos en directo' },
          role: { es: 'Bajista estrella' },
          country: 'ESP',
        },
        'prueba',
        scopeOf('venues'),
      ),
    ).toEqual([
      'prueba.city: Villa Inventada',
      // "Nos vemos en directo" es un literal de §2, pero no está en §1 ni en §4.
      'prueba.name.es: "Nos vemos en directo"',
      'prueba.role.es: "Bajista estrella"',
      'prueba.country: ESP',
    ]);
    // Un valor corto no vale por aparecer dentro de otra palabra ni en otro apartado.
    expect(withoutSource({ role: { es: 'Voz' } }, 'm', scopeOf('members'))).toEqual([]);
    expect(withoutSource({ name: 'Marina' }, 'c', scopeOf('concerts'))).toEqual(['c.name: Marina']);
    expect(withoutSource({ organizer: 'Club Fun' }, 'c', scopeOf('concerts'))).toEqual([
      'c.organizer: Club Fun',
    ]);
    // Fechas e instantes: el día y la hora deben constar en el apartado.
    expect(withoutSource({ date: '2026-12-04' }, 'c', scopeOf('concerts'))).toEqual([]);
    expect(withoutSource({ published_on: '2026-05-20' }, 'p', scopeOf('press'))).toEqual([]);
    expect(withoutSource({ date: '2026-12-05' }, 'c', scopeOf('concerts'))).toEqual([
      'c.date: 2026-12-05',
    ]);
    expect(withoutSource({ doors_at: '2026-12-04T21:00+01:00' }, 'c', scopeOf('concerts'))).toEqual(
      ['c.doors_at: 2026-12-04T21:00+01:00'],
    );
    // En inglés solo valen los textos en inglés de la banda (hoy no hay ninguno).
    expect(withoutSource({ role: { es: 'Voz', en: 'Voz' } }, 'm', scopeOf('members'))).toEqual([
      'm.role.en: "Voz"',
    ]);
  });

  it('cada dato tiene fuente en su apartado de docs/fuentes.md (los textos, literales)', () => {
    const missing = Object.entries(SEED_FILES).flatMap(([collection, rows]) =>
      withoutSource(rows, collection, scopeOf(collection as CollectionName)),
    );
    expect(missing).toEqual([]);
  });

  it('nunca un correo, "a49rockband" ni "A-49 Sevilla"', () => {
    expect(publishingProblem(JSON.stringify(SEED_FILES))).toBeUndefined();
  });

  it('los datos de la banda no se duplican en las semillas: salen de site.ts', () => {
    expect(SEED_FILES).not.toHaveProperty('settings');
    expect(JSON.stringify(SEED_FILES)).not.toContain('instagram.com');
  });
});
