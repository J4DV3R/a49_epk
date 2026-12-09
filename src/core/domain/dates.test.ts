import { describe, expect, it } from 'vitest';
import {
  addDays,
  calendarDate,
  compareDates,
  dateInZone,
  formatDate,
  formatTime,
  hasTime,
  isDateValue,
  isIsoDate,
  isIsoDateTime,
  offsetAt,
  toInstant,
  toSchemaDate,
  toZonedIso,
  zonedInstant,
} from './dates';

describe('validación de fechas', () => {
  it('isIsoDate acepta solo fechas de calendario que existen', () => {
    expect(isIsoDate('2026-12-04')).toBe(true);
    expect(isIsoDate('2028-02-29')).toBe(true);
    expect(isIsoDate('2026-02-29')).toBe(false);
    expect(isIsoDate('2026-13-01')).toBe(false);
    expect(isIsoDate('2026-12-4')).toBe(false);
    expect(isIsoDate('2026-12-04T20:30+01:00')).toBe(false);
    expect(isIsoDate(20261204)).toBe(false);
  });

  it('isIsoDateTime exige zona y una hora válida', () => {
    expect(isIsoDateTime('2026-12-04T20:30+01:00')).toBe(true);
    expect(isIsoDateTime('2026-12-04T20:30:15.123Z')).toBe(true);
    expect(isIsoDateTime('2026-12-04T20:30')).toBe(false);
    expect(isIsoDateTime('2026-12-04T24:00+01:00')).toBe(false);
    expect(isIsoDateTime('2026-02-30T20:30+01:00')).toBe(false);
  });

  it('isDateValue y hasTime distinguen fecha sola de instante', () => {
    expect(isDateValue('2026-05-01')).toBe(true);
    expect(isDateValue(new Date('x'))).toBe(false);
    expect(hasTime('2026-05-01')).toBe(false);
    expect(hasTime('2026-05-01T19:30+02:00')).toBe(true);
    expect(hasTime(new Date())).toBe(true);
  });
});

describe('zona Europe/Madrid', () => {
  it('desfase de invierno y de verano', () => {
    expect(offsetAt(new Date('2026-12-04T19:30:00Z'))).toBe('+01:00');
    expect(offsetAt(new Date('2026-05-01T17:30:00Z'))).toBe('+02:00');
  });

  it('cambio de hora de primavera (29 de marzo de 2026, 02:00 → 03:00)', () => {
    expect(offsetAt(new Date('2026-03-29T00:59:59Z'))).toBe('+01:00');
    expect(offsetAt(new Date('2026-03-29T01:00:00Z'))).toBe('+02:00');
  });

  it('cambio de hora de otoño (25 de octubre de 2026, 03:00 → 02:00)', () => {
    expect(offsetAt(new Date('2026-10-25T00:59:59Z'))).toBe('+02:00');
    expect(offsetAt(new Date('2026-10-25T01:00:00Z'))).toBe('+01:00');
  });

  it('dateInZone usa el día de Madrid, no el de UTC', () => {
    expect(dateInZone(new Date('2026-12-04T22:59:59Z'))).toBe('2026-12-04');
    expect(dateInZone(new Date('2026-12-04T23:00:00Z'))).toBe('2026-12-05');
    expect(dateInZone(new Date('2026-05-01T21:59:59Z'))).toBe('2026-05-01');
    expect(dateInZone(new Date('2026-05-01T22:00:00Z'))).toBe('2026-05-02');
    expect(dateInZone(new Date('2026-12-04T23:00:00Z'), 'UTC')).toBe('2026-12-04');
  });

  it('zonedInstant convierte la hora local de Madrid en instante', () => {
    expect(zonedInstant('2026-12-04', '20:30').toISOString()).toBe('2026-12-04T19:30:00.000Z');
    expect(zonedInstant('2026-05-01', '19:30').toISOString()).toBe('2026-05-01T17:30:00.000Z');
    expect(zonedInstant('2026-03-29', '03:30').toISOString()).toBe('2026-03-29T01:30:00.000Z');
    // Hora repetida en otoño: la primera (aún en horario de verano).
    expect(zonedInstant('2026-10-25', '02:30').toISOString()).toBe('2026-10-25T00:30:00.000Z');
    // Hora que no existe en primavera: avanza lo que dura el salto (Temporal "compatible").
    expect(zonedInstant('2026-03-29', '02:30').toISOString()).toBe('2026-03-29T01:30:00.000Z');
    expect(toZonedIso(zonedInstant('2026-03-29', '02:30'))).toBe('2026-03-29T03:30+02:00');
    expect(toZonedIso(zonedInstant('2026-03-29', '02:00'))).toBe('2026-03-29T03:00+02:00');
    expect(toZonedIso(zonedInstant('2026-03-29', '02:59'))).toBe('2026-03-29T03:59+02:00');
    // Justo antes y después del salto no cambia nada.
    expect(toZonedIso(zonedInstant('2026-03-29', '01:59'))).toBe('2026-03-29T01:59+01:00');
    expect(toZonedIso(zonedInstant('2026-03-29', '03:00'))).toBe('2026-03-29T03:00+02:00');
    // Otra zona con salto distinto (Nueva York, 8 de marzo de 2026): 02:30 → 03:30-04:00.
    expect(
      toZonedIso(zonedInstant('2026-03-08', '02:30', 'America/New_York'), 'America/New_York'),
    ).toBe('2026-03-08T03:30-04:00');
    expect(() => zonedInstant('2026-12-04', '25:00')).toThrow();
    expect(() => zonedInstant('2026-12-4', '20:30')).toThrow();
  });

  it('toZonedIso escribe la hora local con desfase, como el JSON-LD de la web actual', () => {
    expect(toZonedIso(new Date('2026-12-04T19:30:00Z'))).toBe('2026-12-04T20:30+01:00');
    expect(toZonedIso(new Date('2026-05-01T17:30:00Z'))).toBe('2026-05-01T19:30+02:00');
    expect(toZonedIso(new Date('2026-05-01T17:30:05Z'))).toBe('2026-05-01T19:30:05+02:00');
    expect(toZonedIso(new Date('2026-05-01T17:30:00Z'), 'UTC')).toBe('2026-05-01T17:30+00:00');
    expect(() => toZonedIso(new Date('x'))).toThrow();
  });
});

describe('valores de fecha del contenido', () => {
  it('calendarDate: la fecha sola tal cual; el instante, en el día de Madrid', () => {
    expect(calendarDate('2026-12-04')).toBe('2026-12-04');
    expect(calendarDate('2026-12-04T23:30:00Z')).toBe('2026-12-05');
    expect(calendarDate(new Date('2026-12-04T22:30:00Z'))).toBe('2026-12-04');
    expect(() => calendarDate('ayer')).toThrow(/Fecha no válida/);
  });

  it('toSchemaDate no inventa horas', () => {
    expect(toSchemaDate('2026-12-04')).toBe('2026-12-04');
    expect(toSchemaDate('2026-12-04T20:30+01:00')).toBe('2026-12-04T20:30+01:00');
    expect(toSchemaDate('2026-12-04T19:30:00Z')).toBe('2026-12-04T20:30+01:00');
    expect(toSchemaDate(new Date('2026-05-01T17:30:00Z'))).toBe('2026-05-01T19:30+02:00');
  });

  it('toInstant solo acepta valores con hora', () => {
    expect(toInstant('2026-12-04T20:30+01:00').toISOString()).toBe('2026-12-04T19:30:00.000Z');
    expect(() => toInstant('2026-12-04')).toThrow(/no lleva hora/);
  });

  it('compareDates y addDays (fin de mes y de año, bisiesto)', () => {
    expect(compareDates('2026-05-01', '2026-12-04')).toBe(-1);
    expect(compareDates('2026-12-04', '2026-12-04')).toBe(0);
    expect(compareDates('2026-12-05', '2026-12-04')).toBe(1);
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(() => addDays('2026-02-30', 1)).toThrow();
  });
});

describe('formatDate()', () => {
  it('reproduce los formatos de la web actual en español', () => {
    // En español, DD-MM-AAAA en los dos estilos (decisión del usuario, 2026-12-09)
    expect(formatDate('2026-12-04', 'es', 'short')).toBe('04-12-2026');
    expect(formatDate('2026-05-01', 'es', 'short')).toBe('01-05-2026');
    expect(formatDate('2026-05-01', 'es', 'long')).toBe('01-05-2026');
    expect(formatDate('2026-12-04T20:30+01:00', 'es', 'long')).toBe('04-12-2026');
  });

  it('usa el día de Madrid aunque el instante sea de otro día en UTC', () => {
    expect(formatDate('2026-12-04T23:30:00Z', 'es', 'short')).toBe('05-12-2026');
  });

  it('formatea en inglés con su propio formato, sin traducir textos', () => {
    expect(formatDate('2026-12-04', 'en', 'short')).toBe('4 Dec 2026');
    expect(formatDate('2026-05-01', 'en', 'long')).toBe('1 May 2026');
  });
});

describe('formatTime', () => {
  it('da la hora local de Sevilla en 24 h, en verano y en invierno', () => {
    expect(formatTime('2026-12-04T20:30+01:00')).toBe('20:30');
    expect(formatTime('2026-05-01T19:30+02:00')).toBe('19:30');
    expect(formatTime('2026-05-01T17:30Z')).toBe('19:30');
  });

  it('falla con una fecha sin hora', () => {
    expect(() => formatTime('2026-05-01')).toThrow(/no lleva hora/);
  });
});
