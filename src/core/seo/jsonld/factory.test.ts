import { describe, expect, it } from 'vitest';
import { EVENT_STATUSES } from '@core/domain/enums';
import { site } from '@core/config/site';
import { expectedFromMain, MEMBER_INSTAGRAM } from './__fixtures__/main';
import { bandId } from './builders';
import { JSONLD_TYPES, JsonLdFactory, jsonLdDocument, serializeJsonLd } from './factory';
import type { MusicEventInput } from './types';

const BAND = 'https://whatthea49.vercel.app/#banda';
const now = new Date('2026-12-08T12:00+01:00');
const factory = new JsonLdFactory({ locale: 'es', now });

const funClub: MusicEventInput = {
  name: 'A-49 y Mar de Plata en Fun Club',
  description: 'Concierto de A-49 y Mar de Plata en Fun Club, Sevilla.',
  image: '/img/cartel-funclub-1000.webp',
  startDate: '2026-12-04',
  doorTime: '2026-12-04T20:30+01:00',
  endDate: '2026-12-04T22:30+01:00',
  eventStatus: 'scheduled',
  location: {
    name: 'Fun Club',
    streetAddress: 'Alameda de Hércules, 61',
    locality: 'Sevilla',
    country: 'ES',
  },
  performers: ['A-49', 'Mar de Plata'],
  ticketsUrl: 'https://entradium.com/events/concierto-a-49-mar-de-plata',
};

const malandar: MusicEventInput = {
  name: 'A-49 en Malandar Music Club',
  description:
    'Concierto de A-49, Sierpes, Anthill y Eighteen Weeks en Malandar Music Club, Sevilla.',
  image: '/img/cartel-malandar-1000.webp',
  startDate: '2026-05-01',
  doorTime: '2026-05-01T19:30+02:00',
  endDate: '2026-05-01T23:30+02:00',
  location: {
    name: 'Malandar Music Club',
    streetAddress: 'Calle Torneo, 43',
    locality: 'Sevilla',
    country: 'ES',
  },
  performers: ['A-49', 'Sierpes', 'Anthill', 'Eighteen Weeks'],
};

const members = ['Marina', 'Javi', 'Carlos', 'Jesús', 'Guille', 'Nico'].map((name) => ({
  name,
  sameAs: [`https://www.instagram.com/${MEMBER_INSTAGRAM[name] ?? ''}/`],
}));
const bolosur = {
  headline: 'A-49, la unión ante el caos',
  url: 'https://bolosur.substack.com/p/a-49-la-union-ante-el-caos',
  publisher: 'Bolosur',
};

describe('JsonLdFactory', () => {
  it('fabrica los seis tipos del diseño', () => {
    expect(JSONLD_TYPES).toEqual([
      'WebSite',
      'MusicGroup',
      'Person',
      'MusicEvent',
      'NewsArticle',
      'BreadcrumbList',
    ]);
  });

  it('rechaza un tipo desconocido', () => {
    expect(() => factory.create('Foo' as 'WebSite', {})).toThrow(/no admitido/);
  });

  it('el @id de la banda sale de la URL canónica de site.ts', () => {
    expect(bandId(site)).toBe(BAND);
  });
});

describe('MusicGroup', () => {
  it('reproduce el JSON-LD de main con los ajustes del ADR 0002 §5', () => {
    const node = factory.create('MusicGroup', {
      members,
      subjectOf: [bolosur],
      events: [funClub, malandar],
    });
    expect(jsonLdDocument([node])).toEqual(expectedFromMain());
  });

  it('sin miembros, prensa ni conciertos no publica esas propiedades vacías', () => {
    const node = factory.create('MusicGroup', {});
    expect(node).not.toHaveProperty('member');
    expect(node).not.toHaveProperty('subjectOf');
    expect(node).not.toHaveProperty('event');
    expect(node.alternateName).toEqual(['A49', 'what.the.a49']);
  });

  it('varias menciones de prensa van en lista', () => {
    const node = factory.create('MusicGroup', {
      subjectOf: [bolosur, { ...bolosur, url: 'https://otro.example/nota' }],
    });
    expect(Array.isArray(node.subjectOf)).toBe(true);
  });

  it('en inglés exige los textos de la banda en inglés (sin recurrir al español)', () => {
    const en = new JsonLdFactory({ locale: 'en', now });
    expect(() => en.create('MusicGroup', {})).toThrow(/Falta "description" de site.ts en "en"/);
  });
});

describe('MusicEvent', () => {
  it('sin hora de inicio, startDate lleva solo la fecha y las puertas van en doorTime', () => {
    const node = factory.create('MusicEvent', malandar);
    expect(node.startDate).toBe('2026-05-01');
    expect(node.doorTime).toBe('2026-05-01T19:30+02:00');
  });

  it('con hora de inicio la escribe en hora de Madrid con su desfase', () => {
    const node = factory.create('MusicEvent', { ...malandar, startDate: '2026-05-01T18:30:00Z' });
    expect(node.startDate).toBe('2026-05-01T20:30+02:00');
  });

  it('un concierto pasado no lleva offers aunque tenga entradas o precios', () => {
    const node = factory.create('MusicEvent', {
      ...funClub,
      offers: [{ name: 'Entrada online', price: '7' }],
    });
    expect(node).not.toHaveProperty('offers');
  });

  it('un concierto futuro (o de hoy) lleva offers', () => {
    const future = { ...funClub, startDate: '2027-01-15', ticketsUrl: 'https://example.org/t' };
    expect(factory.create('MusicEvent', future).offers).toEqual([
      { '@type': 'Offer', url: 'https://example.org/t' },
    ]);
    const today = new JsonLdFactory({ locale: 'es', now: new Date('2026-12-04T22:00+01:00') });
    expect(today.create('MusicEvent', funClub)).toHaveProperty('offers');
    expect(
      factory.create('MusicEvent', {
        ...future,
        offers: [
          { name: 'Entrada online', price: '7', url: 'https://example.org/t' },
          { name: 'Entrada en taquilla', price: '10' },
        ],
      }).offers,
    ).toEqual([
      {
        '@type': 'Offer',
        name: 'Entrada online',
        price: '7',
        priceCurrency: 'EUR',
        url: 'https://example.org/t',
      },
      { '@type': 'Offer', name: 'Entrada en taquilla', price: '10', priceCurrency: 'EUR' },
    ]);
  });

  it('sin entradas ni precios no lleva offers aunque sea futuro', () => {
    const node = factory.create('MusicEvent', { ...malandar, startDate: '2027-01-15' });
    expect(node).not.toHaveProperty('offers');
  });

  it('la banda va primero, enlazada por @id, también si el cartel la escribe "A49"', () => {
    const node = factory.create('MusicEvent', { ...malandar, performers: ['Sierpes', 'A49'] });
    expect(node.performer).toEqual([
      { '@type': 'MusicGroup', '@id': BAND, name: 'A-49' },
      { '@type': 'MusicGroup', name: 'Sierpes' },
    ]);
  });

  it('traduce cada event_status del modelo a su URL de schema.org', () => {
    const expected = {
      scheduled: 'EventScheduled',
      cancelled: 'EventCancelled',
      postponed: 'EventPostponed',
      rescheduled: 'EventRescheduled',
      moved_online: 'EventMovedOnline',
    } as const;
    for (const status of EVENT_STATUSES) {
      const node = factory.create('MusicEvent', { ...malandar, eventStatus: status });
      expect(node.eventStatus).toBe(`https://schema.org/${expected[status]}`);
    }
    expect(malandar).not.toHaveProperty('eventStatus');
    expect(factory.create('MusicEvent', malandar).eventStatus).toBe(
      'https://schema.org/EventScheduled',
    );
  });

  it('con ficha y dirección, publica la URL y la dirección completas', () => {
    const node = factory.create('MusicEvent', {
      ...malandar,
      path: '/conciertos/malandar-2026-05-01/',
      eventStatus: 'postponed',
      location: { ...malandar.location, streetAddress: 'Calle X, 1', postalCode: '41001' },
    });
    expect(node.url).toBe('https://whatthea49.vercel.app/conciertos/malandar-2026-05-01/');
    expect(node.eventStatus).toBe('https://schema.org/EventPostponed');
    expect(node.location).toEqual({
      '@type': 'Place',
      name: 'Malandar Music Club',
      address: {
        '@type': 'PostalAddress',
        streetAddress: 'Calle X, 1',
        postalCode: '41001',
        addressLocality: 'Sevilla',
        addressCountry: 'ES',
      },
    });
  });
});

describe('Person, WebSite, NewsArticle y BreadcrumbList', () => {
  it('Person enlaza con la banda', () => {
    expect(
      factory.create('Person', {
        name: 'Marina',
        path: '/banda/marina/',
        image: '/img/retrato-marina-800.webp',
      }),
    ).toEqual({
      '@type': 'Person',
      name: 'Marina',
      url: 'https://whatthea49.vercel.app/banda/marina/',
      image: 'https://whatthea49.vercel.app/img/retrato-marina-800.webp',
      memberOf: { '@id': BAND },
    });
  });

  it('WebSite con los nombres de la banda y el idioma', () => {
    expect(factory.create('WebSite', {})).toEqual({
      '@type': 'WebSite',
      '@id': 'https://whatthea49.vercel.app/#web',
      name: 'A-49',
      alternateName: ['A49', 'what.the.a49'],
      url: 'https://whatthea49.vercel.app/',
      inLanguage: 'es',
      publisher: { '@id': BAND },
    });
  });

  it('NewsArticle con la banda como autora y editora', () => {
    const band = { '@type': 'MusicGroup', '@id': BAND, name: 'A-49', url: site.url };
    expect(
      factory.create('NewsArticle', {
        headline: 'Titular',
        path: '/noticias/titular/',
        images: ['/img/x.webp'],
        datePublished: '2026-12-08T10:00+01:00',
      }),
    ).toEqual({
      '@type': 'NewsArticle',
      headline: 'Titular',
      url: 'https://whatthea49.vercel.app/noticias/titular/',
      mainEntityOfPage: 'https://whatthea49.vercel.app/noticias/titular/',
      image: ['https://whatthea49.vercel.app/img/x.webp'],
      datePublished: '2026-12-08T10:00+01:00',
      inLanguage: 'es',
      author: band,
      publisher: band,
    });
  });

  it('BreadcrumbList numera desde 1 con URL completas', () => {
    expect(
      factory.create('BreadcrumbList', {
        items: [
          { name: 'Inicio', path: '/' },
          { name: 'Conciertos', path: '/conciertos/' },
        ],
      }),
    ).toEqual({
      '@type': 'BreadcrumbList',
      itemListElement: [
        {
          '@type': 'ListItem',
          position: 1,
          name: 'Inicio',
          item: 'https://whatthea49.vercel.app/',
        },
        {
          '@type': 'ListItem',
          position: 2,
          name: 'Conciertos',
          item: 'https://whatthea49.vercel.app/conciertos/',
        },
      ],
    });
    expect(() => factory.create('BreadcrumbList', { items: [] })).toThrow();
  });
});

describe('documento y serialización', () => {
  it('un nodo suelto lleva @context; varios van en @graph', () => {
    const a = factory.create('WebSite', {});
    const b = factory.create('MusicGroup', {});
    expect(jsonLdDocument([])).toBeUndefined();
    expect(jsonLdDocument([a])).toEqual({ '@context': 'https://schema.org', ...a });
    expect(jsonLdDocument([a, b])).toEqual({ '@context': 'https://schema.org', '@graph': [a, b] });
  });

  it('escapa lo que podría cerrar el <script>', () => {
    const json = serializeJsonLd({ name: '</script><b>&' });
    expect(json).not.toContain('<');
    expect(json).not.toContain('>');
    expect(JSON.parse(json)).toEqual({ name: '</script><b>&' });
  });

  it('nunca publica un correo ni "A-49 Sevilla"', () => {
    expect(() => serializeJsonLd({ email: 'alguien@example.com' })).toThrow(/correo/);
    expect(() => serializeJsonLd({ name: 'A-49 Sevilla' })).toThrow(/autovía/);
    const group = jsonLdDocument([
      factory.create('MusicGroup', { members, subjectOf: [bolosur], events: [funClub, malandar] }),
    ]);
    expect(() => serializeJsonLd(group ?? {})).not.toThrow();
  });
});
