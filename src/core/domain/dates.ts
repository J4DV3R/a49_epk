import { LOCALE_TAGS, type Locale } from '@core/i18n/locales';

/**
 * Fechas del contenido en la zona horaria de la banda. Funciones puras, sin dependencias de
 * servidor: las usan el build, el cron y el cliente.
 *
 * Un valor de fecha del contenido (`DateValue`) es:
 * - una fecha de calendario `AAAA-MM-DD`, cuando no se conoce la hora (por ejemplo, la hora de
 *   inicio de un concierto que no consta en ninguna fuente), o
 * - un instante: fecha y hora ISO 8601 con zona (`2026-12-04T20:30+01:00`) o un `Date`.
 */

export const TIME_ZONE = 'Europe/Madrid';

/** Fecha de calendario `AAAA-MM-DD`. */
export type IsoDate = string;

export type DateValue = string | Date;

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const DATE_TIME_RE =
  /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})$/;
const TIME_RE = /^(\d{2}):(\d{2})$/;

/** ¿Es una fecha de calendario `AAAA-MM-DD` que existe? */
export function isIsoDate(value: unknown): value is IsoDate {
  if (typeof value !== 'string') return false;
  const match = DATE_RE.exec(value);
  if (!match) return false;
  const [, y, m, d] = match.map(Number) as [number, number, number, number];
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

/** ¿Es una fecha y hora ISO 8601 con zona (`Z` o `±hh:mm`) que existe? */
export function isIsoDateTime(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const match = DATE_TIME_RE.exec(value);
  if (!match || !isIsoDate(match[1])) return false;
  const [hours, minutes, seconds] = [match[2], match[3], match[4] ?? '0'].map(Number) as [
    number,
    number,
    number,
  ];
  return hours < 24 && minutes < 60 && seconds < 60 && !Number.isNaN(Date.parse(value));
}

/** ¿Es un valor de fecha válido del contenido (fecha sola, fecha y hora con zona, o `Date`)? */
export function isDateValue(value: unknown): value is DateValue {
  if (value instanceof Date) return !Number.isNaN(value.getTime());
  return isIsoDate(value) || isIsoDateTime(value);
}

/** ¿Lleva hora? Una fecha `AAAA-MM-DD` no la lleva. */
export function hasTime(value: DateValue): boolean {
  return !(typeof value === 'string' && isIsoDate(value));
}

function assertDateValue(value: DateValue): void {
  if (!isDateValue(value)) throw new Error(`Fecha no válida: ${String(value)}`);
}

interface ZonedParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
}

const formatters = new Map<string, Intl.DateTimeFormat>();

function formatterFor(timeZone: string): Intl.DateTimeFormat {
  let formatter = formatters.get(timeZone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    formatters.set(timeZone, formatter);
  }
  return formatter;
}

function zonedParts(instant: Date, timeZone: string): ZonedParts {
  const parts: Partial<Record<Intl.DateTimeFormatPartTypes, number>> = {};
  for (const { type, value } of formatterFor(timeZone).formatToParts(instant)) {
    if (type !== 'literal') parts[type] = Number(value);
  }
  const { year, month, day, hour, minute, second } = parts;
  if ([year, month, day, hour, minute, second].some((n) => n === undefined)) {
    throw new Error(`No se pudo leer la fecha en la zona ${timeZone}`);
  }
  return { year, month, day, hour, minute, second } as ZonedParts;
}

const pad = (n: number, size = 2) => String(n).padStart(size, '0');

/** Minutos de diferencia de la zona respecto a UTC en un instante (Madrid: 60 en invierno, 120 en verano). */
function offsetMinutes(instant: Date, timeZone: string): number {
  const p = zonedParts(instant, timeZone);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  const whole = Math.floor(instant.getTime() / 1000) * 1000;
  return Math.round((asUtc - whole) / 60_000);
}

function formatOffset(minutes: number): string {
  const sign = minutes < 0 ? '-' : '+';
  const abs = Math.abs(minutes);
  return `${sign}${pad(Math.floor(abs / 60))}:${pad(abs % 60)}`;
}

/** Desfase de la zona en un instante, como `+01:00`. */
export function offsetAt(instant: Date, timeZone = TIME_ZONE): string {
  return formatOffset(offsetMinutes(instant, timeZone));
}

/** Fecha de calendario de un instante en la zona. */
export function dateInZone(instant: Date, timeZone = TIME_ZONE): IsoDate {
  const p = zonedParts(instant, timeZone);
  return `${pad(p.year, 4)}-${pad(p.month)}-${pad(p.day)}`;
}

/** Instante de un valor con hora. Una fecha sola no es un instante y da error. */
export function toInstant(value: DateValue): Date {
  assertDateValue(value);
  if (!hasTime(value)) throw new Error(`"${String(value)}" no lleva hora`);
  return value instanceof Date ? new Date(value.getTime()) : new Date(value);
}

/** Fecha de calendario de un valor del contenido en la zona. Una fecha sola se toma tal cual. */
export function calendarDate(value: DateValue, timeZone = TIME_ZONE): IsoDate {
  assertDateValue(value);
  return hasTime(value) ? dateInZone(toInstant(value), timeZone) : (value as IsoDate);
}

/**
 * Instante de una hora local de la zona: `zonedInstant('2026-12-04', '20:30')`.
 * Igual que `Temporal` con `disambiguation: 'compatible'`:
 * - en el cambio de otoño, una hora repetida se toma la primera vez (aún en horario de verano);
 * - en el de primavera, una hora que no existe avanza lo que dura el salto
 *   (`02:30` → `03:30+02:00` en Madrid).
 */
export function zonedInstant(date: IsoDate, time: string, timeZone = TIME_ZONE): Date {
  const timeMatch = TIME_RE.exec(time);
  if (!isIsoDate(date) || !timeMatch) throw new Error(`Fecha u hora no válidas: ${date} ${time}`);
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  const [hours, minutes] = [Number(timeMatch[1]), Number(timeMatch[2])];
  if (hours > 23 || minutes > 59) throw new Error(`Hora no válida: ${time}`);
  const wall = Date.UTC(y, m - 1, d, hours, minutes);
  // Se prueba con el desfase de unas horas antes y después: el primero que cuadra es el bueno.
  for (const probe of [wall - 12 * 3_600_000, wall + 12 * 3_600_000]) {
    const candidate = wall - offsetMinutes(new Date(probe), timeZone) * 60_000;
    const back = zonedParts(new Date(candidate), timeZone);
    if (
      back.hour === hours &&
      back.minute === minutes &&
      dateInZone(new Date(candidate), timeZone) === date
    ) {
      return new Date(candidate);
    }
  }
  // Hora que no existe (salto de primavera): se avanza lo que dura el salto, con el desfase de
  // antes del cambio, como `Temporal` con `disambiguation: 'compatible'` (02:30 → 03:30+02:00).
  return new Date(wall - offsetMinutes(new Date(wall - 12 * 3_600_000), timeZone) * 60_000);
}

/** ISO 8601 en la hora local de la zona con su desfase: `2026-12-04T20:30+01:00` (segundos solo si los hay). */
export function toZonedIso(instant: Date, timeZone = TIME_ZONE): string {
  if (Number.isNaN(instant.getTime())) throw new Error('Instante no válido');
  const p = zonedParts(instant, timeZone);
  const seconds = p.second ? `:${pad(p.second)}` : '';
  return `${dateInZone(instant, timeZone)}T${pad(p.hour)}:${pad(p.minute)}${seconds}${offsetAt(instant, timeZone)}`;
}

/**
 * Valor para schema.org y feeds: la fecha sola tal cual (sin inventar una hora) o el instante en
 * la hora local de la zona con su desfase.
 */
export function toSchemaDate(value: DateValue, timeZone = TIME_ZONE): string {
  assertDateValue(value);
  return hasTime(value) ? toZonedIso(toInstant(value), timeZone) : (value as IsoDate);
}

/** Hora local para mostrar, en 24 h (`20:30`). Falla si el valor no lleva hora. */
export function formatTime(value: DateValue, timeZone = TIME_ZONE): string {
  assertDateValue(value);
  if (!hasTime(value)) throw new Error(`El valor no lleva hora: ${String(value)}`);
  const p = zonedParts(toInstant(value), timeZone);
  return `${pad(p.hour)}:${pad(p.minute)}`;
}

/** Orden cronológico de fechas de calendario. */
export function compareDates(a: IsoDate, b: IsoDate): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** Fecha de calendario desplazada `days` días. */
export function addDays(date: IsoDate, days: number): IsoDate {
  if (!isIsoDate(date)) throw new Error(`Fecha no válida: ${date}`);
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

/**
 * Fecha para mostrar en el idioma de la página. En español, siempre DD-MM-AAAA (`04-12-2026`),
 * la misma que se escribe en los formularios (decisión del usuario, 2026-12-09). En inglés, por
 * estilo:
 * - `short`: `4 Dec 2026` (listados de conciertos);
 * - `long`: `1 May 2026` (fichas, línea del próximo concierto).
 */
export function formatDate(value: DateValue, locale: Locale, style: 'short' | 'long'): string {
  const iso = calendarDate(value);
  if (locale === 'es') return iso.split('-').reverse().join('-');
  const [y, m, d] = iso.split('-').map(Number) as [number, number, number];
  const options: Intl.DateTimeFormatOptions =
    style === 'long'
      ? { dateStyle: 'long', timeZone: 'UTC' }
      : { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' };
  const text = new Intl.DateTimeFormat(LOCALE_TAGS[locale], options).format(
    new Date(Date.UTC(y, m - 1, d)),
  );
  // Algunos motores abrevian con punto (`Sept.`); la web escribe la abreviatura sin él.
  return style === 'short' ? text.replace(/(\p{L})\./gu, '$1') : text;
}
