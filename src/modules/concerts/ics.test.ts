import { describe, expect, it } from 'vitest';
import { escapeIcsText, foldIcsLine, renderConcertsIcs } from './ics';
import { concertSchema, venueSchema } from './schema';

const venue = venueSchema.parse({
  id: 'fun-club',
  name: 'Fun Club',
  city: 'Sevilla',
  address: 'Alameda de Hércules, 86',
  country: 'ES',
});

const venues = new Map([[venue.id, venue]]);

const baseConcert = concertSchema.parse({
  id: 'fun-club-2026-12-04',
  slug: 'fun-club-2026-12-04',
  date: '2026-12-04',
  starts_at: null,
  doors_at: '2026-12-04T20:30+01:00',
  venue_id: 'fun-club',
  name: { es: 'A-49 y Mar de Plata en Fun Club' },
  description: { es: 'Concierto de Mar de Plata y A-49 en Fun Club, Sevilla.' },
  organizer: 'Fun Club',
  event_status: 'scheduled',
  tickets_url: 'https://entradium.com/events/ejemplo',
  lineup: ['Mar de Plata', 'A-49'],
  status: 'published',
});

describe('RFC 5545 helpers', () => {
  it('escapeIcsText escapa comas, puntos y coma, barras y saltos de línea', () => {
    expect(escapeIcsText('Sala A, Sevilla; puertas\n20:30 \\ fin')).toBe(
      'Sala A\\, Sevilla\\; puertas\\n20:30 \\\\ fin',
    );
  });

  it('foldIcsLine pliega líneas largas a <= 75 octetos UTF-8 sin partir multibyte', () => {
    const long = `DESCRIPTION:${'áéíóú '.repeat(25)}`;
    const folded = foldIcsLine(long);
    const segments = folded.split('\r\n');
    expect(segments.length).toBeGreaterThan(1);
    for (const [i, segment] of segments.entries()) {
      expect(Buffer.byteLength(segment, 'utf8')).toBeLessThanOrEqual(75);
      if (i > 0) expect(segment.startsWith(' ')).toBe(true);
    }
  });
});

describe('renderConcertsIcs()', () => {
  it('sin starts_at empieza a la hora de puertas y en pasados enlaza la ficha, no las entradas', () => {
    const ics = renderConcertsIcs([baseConcert], venues, 'es', {
      now: new Date('2026-12-09T12:00+01:00'),
    });
    expect(ics).toContain('\r\n');
    expect(ics).toContain('BEGIN:VTIMEZONE\r\n');
    expect(ics).toContain('DTSTART;TZID=Europe/Madrid:20261204T203000\r\n');
    expect(ics).toContain('DTEND;TZID=Europe/Madrid:20261204T223000\r\n');
    expect(ics).toContain('UID:fun-club-2026-12-04@a49epk.vercel.app\r\n');
    expect(ics).toContain('URL:https://a49epk.vercel.app/conciertos/fun-club-2026-12-04/\r\n');
    expect(ics).toContain('STATUS:CONFIRMED\r\n');
    expect(ics).not.toContain('entradium.com');
  });

  it('sin starts_at ni doors_at es un evento de día completo, sin inventar hora', () => {
    const allDay = concertSchema.parse({ ...baseConcert, doors_at: null });
    const ics = renderConcertsIcs([allDay], venues, 'es', {
      now: new Date('2026-12-09T12:00+01:00'),
    });
    expect(ics).not.toContain('BEGIN:VTIMEZONE');
    expect(ics).toContain('DTSTART;VALUE=DATE:20261204\r\n');
    expect(ics).toContain('DTEND;VALUE=DATE:20261205\r\n');
  });

  it('sin ficha en el idioma enlaza la web', () => {
    const ics = renderConcertsIcs([{ ...baseConcert, name: { es: 'A', en: 'A' } }], venues, 'en', {
      now: new Date('2026-12-09T12:00+01:00'),
    });
    expect(ics).toContain('URL:https://a49epk.vercel.app/\r\n');
  });

  it('incluye tickets_url si es futuro y TZID=Europe/Madrid + VTIMEZONE si hay starts_at', () => {
    const timed = concertSchema.parse({
      ...baseConcert,
      id: 'verano-2027-06-15',
      slug: 'verano-2027-06-15',
      date: '2027-06-15',
      starts_at: '2027-06-15T21:30+02:00',
      doors_at: '2027-06-15T20:30+02:00',
      ends_at: '2027-06-15T23:45+02:00',
      event_status: 'cancelled',
    });
    const ics = renderConcertsIcs([timed], venues, 'es', {
      now: new Date('2026-12-09T12:00+01:00'),
    });
    expect(ics).toContain('BEGIN:VTIMEZONE\r\n');
    expect(ics).toContain('TZID:Europe/Madrid\r\n');
    expect(ics).toContain('DTSTART;TZID=Europe/Madrid:20270615T213000\r\n');
    expect(ics).toContain('DTEND;TZID=Europe/Madrid:20270615T234500\r\n');
    expect(ics).toContain('URL:https://entradium.com/events/ejemplo\r\n');
    expect(ics).toContain('STATUS:CANCELLED\r\n');
  });
});
