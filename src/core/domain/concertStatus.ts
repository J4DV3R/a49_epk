import { calendarDate, compareDates, dateInZone, hasTime, TIME_ZONE, toInstant } from './dates';
import type { DateValue } from './dates';
import { specification, type Specification } from './specification';

/**
 * Estado de un concierto respecto a "ahora", con la regla de la web actual (main): un concierto
 * es próximo hasta que termina su día y pasa a "Anteriores" al día siguiente. El día se cuenta
 * en la hora de Madrid, para que el build, el cron diario y el navegador den lo mismo.
 *
 * - `upcoming`: su día aún no ha llegado.
 * - `today`: es hoy. Se lista con los próximos y conserva Entradas, como en la web actual.
 * - `past`: su día ya pasó. Sin Entradas y sin `offers` en el JSON-LD.
 */
export type ConcertStatus = 'upcoming' | 'today' | 'past';

/** Estado del evento según schema.org (`event_status`): programado, cancelado, aplazado… */
export const EVENT_STATUSES = [
  'EventScheduled',
  'EventCancelled',
  'EventPostponed',
  'EventRescheduled',
  'EventMovedOnline',
] as const;
export type EventStatus = (typeof EVENT_STATUSES)[number];

export function concertStatus(date: DateValue, now: Date, timeZone = TIME_ZONE): ConcertStatus {
  const order = compareDates(calendarDate(date, timeZone), dateInZone(now, timeZone));
  return order > 0 ? 'upcoming' : order === 0 ? 'today' : 'past';
}

/** Va en "Próximos conciertos": el de hoy también. */
export function isUpcoming(status: ConcertStatus): boolean {
  return status !== 'past';
}

/** Specification de "próximo" (hoy incluido) para un instante dado. */
export function upcomingSpec<T>(
  dateOf: (item: T) => DateValue,
  now: Date,
  timeZone = TIME_ZONE,
): Specification<T> {
  return specification((item) => isUpcoming(concertStatus(dateOf(item), now, timeZone)));
}

/** Clave para ordenar: el día en Madrid y, si hay hora, el instante. Sin hora va antes. */
function sortKey(value: DateValue, timeZone: string): [string, number] {
  return [calendarDate(value, timeZone), hasTime(value) ? toInstant(value).getTime() : -Infinity];
}

function compareKeys([dayA, timeA]: [string, number], [dayB, timeB]: [string, number]): number {
  return compareDates(dayA, dayB) || (timeA === timeB ? 0 : timeA < timeB ? -1 : 1);
}

export interface SplitConcerts<T> {
  /** Del más cercano al más lejano. */
  upcoming: T[];
  /** Del más reciente al más antiguo. */
  past: T[];
}

/** Reparte los conciertos entre próximos y anteriores, ordenados como en la web actual. */
export function splitConcerts<T>(
  items: readonly T[],
  dateOf: (item: T) => DateValue,
  now: Date,
  timeZone = TIME_ZONE,
): SplitConcerts<T> {
  const keyed = items.map((item) => ({ item, key: sortKey(dateOf(item), timeZone) }));
  const isNext = upcomingSpec<(typeof keyed)[number]>((k) => dateOf(k.item), now, timeZone);
  const upcoming = keyed.filter((k) => isNext.isSatisfiedBy(k));
  const past = keyed.filter((k) => !isNext.isSatisfiedBy(k));
  return {
    upcoming: upcoming.sort((a, b) => compareKeys(a.key, b.key)).map((k) => k.item),
    past: past.sort((a, b) => compareKeys(b.key, a.key)).map((k) => k.item),
  };
}

/** El próximo concierto (hoy incluido), o `undefined` si no hay ninguno. */
export function nextConcert<T>(
  items: readonly T[],
  dateOf: (item: T) => DateValue,
  now: Date,
  timeZone = TIME_ZONE,
): T | undefined {
  return splitConcerts(items, dateOf, now, timeZone).upcoming[0];
}
