import type { APIRoute } from 'astro';
import { DEFAULT_LOCALE } from '@core/i18n/locales';
import { renderConcertsIcs } from '@modules/concerts/ics';
import { listConcerts, listVenues, splitPublishedConcerts } from '@modules/concerts/schema';

export const GET: APIRoute = async () => {
  const now = new Date();
  const [concerts, venues] = await Promise.all([listConcerts(), listVenues()]);
  const { upcoming, past } = splitPublishedConcerts(concerts, now);
  const body = renderConcertsIcs([...upcoming, ...past], venues, DEFAULT_LOCALE, { now });
  return new Response(body, {
    headers: {
      'Content-Type': 'text/calendar; charset=utf-8',
      'Content-Disposition': 'inline; filename="a49-conciertos.ics"',
    },
  });
};
