import { describe, expect, it } from 'vitest';
import {
  concertStatus,
  isUpcoming,
  nextConcert,
  splitConcerts,
  upcomingSpec,
} from './concertStatus';

/** Instante a partir de la hora local de Madrid escrita con su desfase. */
const at = (iso: string) => new Date(iso);

describe('concertStatus(): regla de la web actual en hora de Madrid', () => {
  const funClub = '2026-12-04';

  it('antes del día: próximo', () => {
    expect(concertStatus(funClub, at('2026-12-03T23:59:59+01:00'))).toBe('upcoming');
    expect(concertStatus(funClub, at('2026-01-01T00:00+01:00'))).toBe('upcoming');
  });

  it('durante todo el día del concierto: hoy (de 00:00 a 23:59:59)', () => {
    expect(concertStatus(funClub, at('2026-12-04T00:00+01:00'))).toBe('today');
    expect(concertStatus(funClub, at('2026-12-04T20:30+01:00'))).toBe('today');
    expect(concertStatus(funClub, at('2026-12-04T23:59:59+01:00'))).toBe('today');
  });

  it('desde la medianoche del día siguiente: anterior', () => {
    expect(concertStatus(funClub, at('2026-12-05T00:00+01:00'))).toBe('past');
    expect(concertStatus(funClub, at('2027-06-01T12:00+02:00'))).toBe('past');
  });

  it('cuenta el día de Madrid aunque en UTC sea otro', () => {
    // 23:30 UTC del día 4 ya es el día 5 en Madrid.
    expect(concertStatus(funClub, at('2026-12-04T23:30:00Z'))).toBe('past');
    // 23:30 UTC del día 3 ya es el día 4 en Madrid.
    expect(concertStatus(funClub, at('2026-12-03T23:30:00Z'))).toBe('today');
    // Con otra zona explícita, cambia el día de referencia.
    expect(concertStatus(funClub, at('2026-12-04T23:30:00Z'), 'UTC')).toBe('today');
  });

  it('medianoche en horario de verano (Malandar, 1 de mayo)', () => {
    const malandar = '2026-05-01';
    expect(concertStatus(malandar, at('2026-04-30T23:59:59+02:00'))).toBe('upcoming');
    expect(concertStatus(malandar, at('2026-05-01T00:00+02:00'))).toBe('today');
    expect(concertStatus(malandar, at('2026-05-01T21:59:59Z'))).toBe('today');
    expect(concertStatus(malandar, at('2026-05-01T22:00:00Z'))).toBe('past');
  });

  it('días de cambio de hora (29 de marzo y 25 de octubre de 2026)', () => {
    // Primavera: el día dura 23 horas.
    expect(concertStatus('2026-03-29', at('2026-03-28T23:00:00Z'))).toBe('today');
    expect(concertStatus('2026-03-29', at('2026-03-29T21:59:59Z'))).toBe('today');
    expect(concertStatus('2026-03-29', at('2026-03-29T22:00:00Z'))).toBe('past');
    // Otoño: el día dura 25 horas.
    expect(concertStatus('2026-10-25', at('2026-10-24T22:00:00Z'))).toBe('today');
    expect(concertStatus('2026-10-25', at('2026-10-25T22:59:59Z'))).toBe('today');
    expect(concertStatus('2026-10-25', at('2026-10-25T23:00:00Z'))).toBe('past');
  });

  it('un concierto con hora se clasifica por su día en Madrid, no por la hora', () => {
    const conHora = '2026-12-04T20:30+01:00';
    expect(concertStatus(conHora, at('2026-12-04T22:00+01:00'))).toBe('today');
    expect(concertStatus(conHora, at('2026-12-05T00:00+01:00'))).toBe('past');
    // Un instante en UTC que cae en otro día de Madrid.
    expect(concertStatus('2026-12-04T23:30:00Z', at('2026-12-05T12:00+01:00'))).toBe('today');
  });

  it('rechaza fechas no válidas', () => {
    expect(() => concertStatus('2026-02-30', at('2026-01-01T00:00Z'))).toThrow();
  });
});

describe('isUpcoming() y upcomingSpec()', () => {
  it('el concierto de hoy sigue siendo próximo', () => {
    expect(isUpcoming('upcoming')).toBe(true);
    expect(isUpcoming('today')).toBe(true);
    expect(isUpcoming('past')).toBe(false);
  });

  it('upcomingSpec se combina como Specification', () => {
    const now = at('2026-12-04T12:00+01:00');
    const spec = upcomingSpec((d: string) => d, now);
    expect(spec.isSatisfiedBy('2026-12-04')).toBe(true);
    expect(spec.isSatisfiedBy('2026-12-03')).toBe(false);
    expect(spec.not().isSatisfiedBy('2026-12-03')).toBe(true);
  });
});

describe('splitConcerts() y nextConcert()', () => {
  const gigs = [
    { id: 'malandar', date: '2026-05-01' },
    { id: 'funclub', date: '2026-12-04' },
    { id: 'futuro-lejano', date: '2027-03-10' },
    { id: 'futuro-cercano', date: '2027-01-15' },
    { id: 'mismo-dia-tarde', date: '2027-01-15T22:00+01:00' },
    { id: 'mismo-dia-pronto', date: '2027-01-15T19:00+01:00' },
  ];
  const dateOf = (g: (typeof gigs)[number]) => g.date;

  it('próximos del más cercano al más lejano; anteriores del más reciente al más antiguo', () => {
    const { upcoming, past } = splitConcerts(gigs, dateOf, at('2026-12-08T10:00+01:00'));
    expect(upcoming.map((g) => g.id)).toEqual([
      'futuro-cercano',
      'mismo-dia-pronto',
      'mismo-dia-tarde',
      'futuro-lejano',
    ]);
    expect(past.map((g) => g.id)).toEqual(['funclub', 'malandar']);
  });

  it('hoy (2026-12-08) no hay próximos de los publicados: solo anteriores', () => {
    const published = gigs.slice(0, 2);
    const { upcoming, past } = splitConcerts(published, dateOf, at('2026-12-08T10:00+01:00'));
    expect(upcoming).toEqual([]);
    expect(past.map((g) => g.id)).toEqual(['funclub', 'malandar']);
    expect(nextConcert(published, dateOf, at('2026-12-08T10:00+01:00'))).toBeUndefined();
  });

  it('el día del concierto aparece como próximo y pasa a anteriores al día siguiente', () => {
    expect(nextConcert(gigs, dateOf, at('2026-12-04T23:00+01:00'))?.id).toBe('funclub');
    expect(nextConcert(gigs, dateOf, at('2026-12-05T00:00+01:00'))?.id).toBe('futuro-cercano');
  });

  it('no altera la lista original', () => {
    const copy = [...gigs];
    splitConcerts(gigs, dateOf, at('2026-12-08T10:00+01:00'));
    expect(gigs).toEqual(copy);
  });
});
