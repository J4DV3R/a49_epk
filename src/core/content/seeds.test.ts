// Semillas de contenido (WP2): válidas, coherentes entre sí y con fuente en docs/fuentes.md.
// El verificador de contenido revisa cada dato; este test impide que llegue uno sin fuente.
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { hasSource, sourceLiterals } from '@core/i18n/approval';
import { publishingProblem } from '@core/seo/guards';
import { content } from './index';
import { SEED_FILES } from './SeedSource';
import type { Media } from './schemas';

const fuentes = readFileSync(new URL('../../../docs/fuentes.md', import.meta.url), 'utf8');
const literals = sourceLiterals(fuentes);
const publicFile = (src: string) => new URL(`../../../public${src}`, import.meta.url);

/**
 * Campos técnicos, sin fuente que citar: identificadores, slugs, referencias, orden, estado de
 * publicación y medidas de las imágenes. `bw_filter` es el ajuste de cada retrato en main
 * (WEB:406-411, atributo `style`), no un texto. `lead` y `key` marcan el formato de main.
 */
const TECHNICAL = new Set([
  'id',
  'slug',
  'status',
  'order',
  'key',
  'lead',
  'venue_id',
  'poster_id',
  'portrait_id',
  'image_id',
  'report_image_id',
  'concert_id',
  'bw_filter',
  'src',
  'width',
  'height',
]);

const isLocalized = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value) && 'es' in value;

/** Datos sin fuente: los textos localizados deben estar literales; el resto, escritos en fuentes.md. */
function withoutSource(value: unknown, path: string): string[] {
  if (Array.isArray(value)) return value.flatMap((v, i) => withoutSource(v, `${path}[${i}]`));
  if (isLocalized(value)) {
    return Object.entries(value).flatMap(([locale, text]) =>
      (Array.isArray(text) ? text : [text])
        .filter((t) => typeof t !== 'string' || !hasSource(t, literals))
        .map((t) => `${path}.${locale}: ${JSON.stringify(t)}`),
    );
  }
  if (typeof value === 'object' && value !== null) {
    return Object.entries(value).flatMap(([key, v]) =>
      TECHNICAL.has(key) ? [] : withoutSource(v, `${path}.${key}`),
    );
  }
  if (typeof value === 'string' && !fuentes.includes(value)) return [`${path}: ${value}`];
  return [];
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
    const [media, venues, members, concerts, press, sections] = await Promise.all([
      content.media(),
      content.venues(),
      content.members(),
      content.concerts(),
      content.press(),
      content.sections(),
    ]);
    expect([
      media.size,
      venues.size,
      members.length,
      concerts.length,
      press.length,
      sections.length,
    ]).toEqual([15, 2, 6, 2, 1, 7]);
  });

  it('ids únicos en cada colección', () => {
    for (const [collection, rows] of Object.entries(SEED_FILES)) {
      const ids = (rows as { id: string }[]).map((r) => r.id);
      expect(new Set(ids).size, collection).toBe(ids.length);
    }
  });

  it('miembros en el orden de los retratos y del JSON-LD de main (ADR 0002 §5)', async () => {
    const members = await content.members();
    expect(members.map((m) => `${m.name} · ${m.role.es}`)).toEqual([
      'Marina · Voz',
      'Javi · Guitarra',
      'Carlos · Guitarra',
      'Jesús · Bajo',
      'Guille · Batería',
      'Nico · Teclados',
    ]);
    expect(members.every((m) => m.bio === undefined)).toBe(true);
  });

  it('conciertos: sin hora de inicio, sin precios ni entradas (pasados, duda 9)', async () => {
    for (const concert of await content.concerts()) {
      expect(concert.starts_at, concert.id).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(concert.tickets_url, concert.id).toBeUndefined();
      expect(concert, concert.id).not.toHaveProperty('prices');
    }
  });

  it('todas las referencias apuntan a registros que existen', async () => {
    const [media, venues, concerts] = await Promise.all([
      content.media(),
      content.venues(),
      content.concerts(),
    ]);
    const concertIds = new Set(concerts.map((c) => c.id));
    type Ref = readonly [
      owner: string,
      ref: string | undefined,
      target: { has(id: string): boolean },
    ];
    const refs: Ref[] = [
      ...(await content.members()).map((m): Ref => [m.id, m.portrait_id, media]),
      ...concerts.flatMap((c): Ref[] => [
        [c.id, c.venue_id, venues],
        [c.id, c.poster_id, media],
        [c.id, c.report_image_id, media],
      ]),
      ...(await content.press()).map((p): Ref => [p.id, p.concert_id, concertIds]),
      ...(await content.sections()).map((s): Ref => [s.id, s.image_id, media]),
    ];
    for (const [owner, ref, target] of refs) {
      if (ref !== undefined) expect(target.has(ref), `${owner} → ${ref}`).toBe(true);
    }
  });

  it('cada imagen existe en public/ con las medidas declaradas', async () => {
    const media: Media[] = [...(await content.media()).values()];
    for (const { id, variants } of media) {
      for (const { src, width, height } of variants) {
        const file = publicFile(src);
        expect(existsSync(file), `${id}: ${src}`).toBe(true);
        expect(webpSize(file), src).toEqual({ width, height });
      }
    }
  });

  it('el control de fuentes detecta un dato inventado', () => {
    expect(
      withoutSource(
        {
          id: 'x',
          city: 'Villa Inventada',
          name: { es: 'La banda' },
          role: { es: 'Bajista estrella' },
        },
        'prueba',
      ),
    ).toEqual(['prueba.city: Villa Inventada', 'prueba.role.es: "Bajista estrella"']);
  });

  it('cada dato tiene fuente en docs/fuentes.md (los textos, literales)', () => {
    const missing = Object.entries(SEED_FILES).flatMap(([collection, rows]) =>
      withoutSource(rows, collection),
    );
    expect(missing).toEqual([]);
  });

  it('nunca un correo ni "A-49 Sevilla"', () => {
    expect(publishingProblem(JSON.stringify(SEED_FILES))).toBeUndefined();
  });

  it('los datos de la banda no se duplican en las semillas: salen de site.ts', () => {
    expect(SEED_FILES).not.toHaveProperty('settings');
    expect(JSON.stringify(SEED_FILES)).not.toContain('instagram.com');
  });
});
