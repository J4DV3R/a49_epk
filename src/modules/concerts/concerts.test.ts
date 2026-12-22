import { describe, expect, it } from 'vitest';
import { ContentService } from '@core/content/ContentService';
import { SEED_FILES, SeedSource } from '@core/content/SeedSource';
import { pageView } from '@core/content/view';
import { seoTitle } from '@core/pages';
import moduleDef from './index';
import { concertsEventInputs, concertsJsonLd } from './jsonld';
import { concertSchema, listVenues } from './schema';
import {
  concertEventItem,
  featuredConcert,
  nextConcertClosing,
  statusLabel,
  titleParams,
  venueOf,
} from './view';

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

  it('un concierto cancelado no lleva Entradas ni offers; uno pospuesto avisa', async () => {
    const [funClub] = SEED_FILES.concerts as Record<string, unknown>[];
    const base = {
      ...funClub,
      date: '2099-01-15',
      starts_at: null,
      doors_at: null,
      ends_at: null,
      tickets_url: 'https://example.org/entradas',
    };
    const cancelled = concertSchema.parse({ ...base, event_status: 'cancelled' });
    const service = new ContentService(new SeedSource({ ...SEED_FILES, concerts: [cancelled] }));
    const [venues, view, [node]] = await Promise.all([
      listVenues(service),
      pageView('es', service),
      concertsJsonLd('es', now, service),
    ]);
    const item = concertEventItem(cancelled, venues, view, true);
    expect(item.status).toBe('Cancelado');
    expect(item.tickets).toBeUndefined();
    expect(node).toMatchObject({ eventStatus: 'https://schema.org/EventCancelled' });
    expect(node).not.toHaveProperty('offers');

    const postponed = concertSchema.parse({ ...base, event_status: 'postponed' });
    expect(concertEventItem(postponed, venues, view, true).tickets).toBeDefined();
    expect(statusLabel(postponed, 'es')).toBe('Pospuesto');
    expect(statusLabel(concertSchema.parse(base), 'es')).toBeUndefined();
    // Ya pasado: el cambio de fecha no se avisa; que no se celebrara, sí.
    const later = new Date('2099-02-01T12:00+01:00');
    const moved = concertSchema.parse({ ...base, event_status: 'rescheduled' });
    expect(statusLabel(moved, 'es')).toBe('Reprogramado');
    expect(statusLabel(moved, 'es', later)).toBeUndefined();
    expect(statusLabel(cancelled, 'es', later)).toBe('Cancelado');
    expect(nextConcertClosing(postponed, venues, 'es')?.status).toBe('Pospuesto');
  });

  it('el título para Google lleva todas las bandas del cartel, la sala y la fecha', async () => {
    const venues = await listVenues();
    const titles = (SEED_FILES.concerts as unknown[]).map((raw) => {
      const concert = concertSchema.parse(raw);
      const params = titleParams(concert, venueOf(concert, venues), 'es');
      return seoTitle('concerts.seo.title.detail', 'x', 'es', params);
    });
    expect(titles).toEqual([
      'A-49 y Mar de Plata en Fun Club, Sevilla · 04-12-2026',
      'A-49, Sierpes, Anthill y Eighteen Weeks en Malandar Music Club, Sevilla · 01-05-2026',
    ]);
    expect(seoTitle('no.existe', 'Contacto', 'es')).toBe('Contacto · A-49');
  });

  it('la portada destaca el próximo sin cancelar o el último que se celebró', () => {
    const [funClub] = SEED_FILES.concerts as Record<string, unknown>[];
    const make = (date: string, event_status: string) =>
      concertSchema.parse({
        ...funClub,
        id: `c-${date}`,
        date,
        starts_at: null,
        doors_at: null,
        ends_at: null,
        event_status,
      });
    const today = new Date('2027-01-10T12:00+01:00');
    const held = make('2026-12-04', 'scheduled');
    const postponed = make('2027-01-05', 'postponed');
    const cancelled = make('2027-03-05', 'cancelled');
    const next = make('2027-04-05', 'scheduled');
    expect(featuredConcert([held, postponed, cancelled, next], today)).toEqual({
      concert: next,
      isNext: true,
    });
    expect(featuredConcert([held, cancelled], today)).toEqual({ concert: cancelled, isNext: true });
    expect(featuredConcert([held, postponed], today)).toEqual({ concert: held, isNext: false });
    expect(featuredConcert([postponed], today).concert).toBeUndefined();
  });
});
