import { describe, expect, it } from 'vitest';
import { ContentService } from '@core/content/ContentService';
import { SEED_FILES, SeedSource } from '@core/content/SeedSource';
import { homeJsonLd } from './home';
import { expectedFromMain, mainJsonLd } from './jsonld/__fixtures__/main';
import { jsonLdDocument, serializeJsonLd } from './jsonld/factory';

const now = new Date('2026-12-08T12:00+01:00');

describe('JSON-LD de la portada (Hito 1)', () => {
  it('desde las semillas equivale al de main con los ajustes del ADR 0002 §5', async () => {
    const [band, web] = await homeJsonLd({ locale: 'es', now });
    expect(band && jsonLdDocument([band])).toEqual(expectedFromMain());
    // El nombre del sitio para los resultados de Google.
    expect(web).toMatchObject({ '@type': 'WebSite', name: 'A-49' });
  });

  it('solo cambia startDate respecto a main: las puertas siguen en doorTime', async () => {
    const [node] = await homeJsonLd({ locale: 'es', now });
    const events = node?.event as { startDate: string; doorTime: string }[];
    expect(events.map((e) => [e.startDate, e.doorTime])).toEqual([
      ['2026-12-04', mainJsonLd.event[0]?.doorTime],
      ['2026-05-01', mainJsonLd.event[1]?.doorTime],
    ]);
  });

  it('se puede publicar: sin correo ni "A-49 Sevilla"', async () => {
    const document = jsonLdDocument(await homeJsonLd({ locale: 'es', now })) ?? {};
    expect(() => serializeJsonLd(document)).not.toThrow();
  });

  it('un concierto futuro va primero y lleva offers si tiene entradas', async () => {
    const future = {
      ...(SEED_FILES.concerts as Record<string, unknown>[])[0],
      id: 'futuro-2027-01-15',
      slug: 'futuro-2027-01-15',
      date: '2027-01-15',
      starts_at: null,
      doors_at: '2027-01-15T21:00+01:00',
      tickets_url: 'https://example.org/entradas',
    };
    const content = new ContentService(
      new SeedSource({ ...SEED_FILES, concerts: [...(SEED_FILES.concerts as unknown[]), future] }),
    );
    const [node] = await homeJsonLd({ locale: 'es', now, content });
    const events = node?.event as { startDate: string; offers?: unknown }[];
    expect(events.map((e) => e.startDate)).toEqual(['2027-01-15', '2026-12-04', '2026-05-01']);
    expect(events[0]?.offers).toEqual([{ '@type': 'Offer', url: 'https://example.org/entradas' }]);
    expect(events[1]).not.toHaveProperty('offers');
  });

  it('ADR-0003: startDate = starts_at ?? date y endDate = ends_at ?? date', async () => {
    const [funClub] = SEED_FILES.concerts as Record<string, unknown>[];
    const timed = {
      ...funClub,
      id: 'con-hora-2027-02-20',
      slug: 'con-hora-2027-02-20',
      date: '2027-02-20',
      starts_at: '2027-02-20T21:30+01:00',
      doors_at: '2027-02-20T20:30+01:00',
      ends_at: '2027-02-20T23:45+01:00',
      event_status: 'postponed',
    };
    const content = new ContentService(new SeedSource({ ...SEED_FILES, concerts: [timed] }));
    const [node] = await homeJsonLd({ locale: 'es', now, content });
    expect(node?.event).toEqual([
      expect.objectContaining({
        startDate: '2027-02-20T21:30+01:00',
        doorTime: '2027-02-20T20:30+01:00',
        endDate: '2027-02-20T23:45+01:00',
        eventStatus: 'https://schema.org/EventPostponed',
      }),
    ]);
  });

  it('en inglés no hay JSON-LD sin los textos de la banda en inglés', async () => {
    await expect(homeJsonLd({ locale: 'en', now })).rejects.toThrow(/en "en"/);
  });
});
