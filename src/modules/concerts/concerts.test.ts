import { describe, expect, it } from 'vitest';
import { ContentService } from '@core/content/ContentService';
import { SEED_FILES, SeedSource } from '@core/content/SeedSource';
import moduleDef from './index';
import { concertsEventInputs, concertsJsonLd } from './jsonld';
import { concertSchema } from './schema';

const now = new Date('2026-12-09T12:00+01:00');

describe('módulo concerts', () => {
  it('es visible en español con las semillas actuales', async () => {
    expect(await moduleDef.isVisible({ locale: 'es' })).toBe(true);
    expect(await moduleDef.isVisible({ locale: 'en' })).toBe(false);
  });

  it('rechaza starts_at en distinto día de Madrid y ends_at anterior a starts_at', () => {
    const [funClub] = SEED_FILES.concerts as Record<string, unknown>[];
    expect(() => concertSchema.parse({ ...funClub, starts_at: '2026-12-05T00:15+01:00' })).toThrow(
      /No cae el día/,
    );
    expect(() =>
      concertSchema.parse({
        ...funClub,
        starts_at: '2026-12-04T22:00+01:00',
        ends_at: '2026-12-04T21:00+01:00',
      }),
    ).toThrow(/anterior al inicio/);
  });

  it('concierto futuro incluye offers y pasado no incluye offers en JSON-LD', async () => {
    const [funClub] = SEED_FILES.concerts as Record<string, unknown>[];
    const future = {
      ...funClub,
      id: 'futuro-2027-01-15',
      slug: 'futuro-2027-01-15',
      date: '2027-01-15',
      starts_at: null,
      doors_at: '2027-01-15T20:30+01:00',
      tickets_url: 'https://example.org/entradas',
    };
    const service = new ContentService(
      new SeedSource({ ...SEED_FILES, concerts: [...(SEED_FILES.concerts as unknown[]), future] }),
    );
    const inputs = await concertsEventInputs('es', now, service);
    expect(inputs.map((e) => e.startDate)).toEqual(['2027-01-15', '2026-12-04', '2026-05-01']);

    const nodes = await concertsJsonLd('es', now, service);
    expect(nodes[0]?.offers).toEqual([{ '@type': 'Offer', url: 'https://example.org/entradas' }]);
    expect(nodes[1]).not.toHaveProperty('offers');
  });
});
