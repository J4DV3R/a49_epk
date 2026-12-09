import type { APIRoute } from 'astro';
import { DEFAULT_LOCALE } from '@core/i18n/locales';
import { renderConcertsIcs } from '@modules/concerts/ics';
import { listConcerts, listVenues, type Concert } from '@modules/concerts/schema';

export async function getStaticPaths() {
  const concerts = await listConcerts();
  return concerts.map((concert) => ({
    params: { slug: concert.slug },
    props: { concert },
  }));
}

export const GET: APIRoute = async ({ props }) => {
  const { concert } = props as { concert: Concert };
  const venues = await listVenues();
  const body = renderConcertsIcs([concert], venues, DEFAULT_LOCALE);
  return new Response(body, {
    headers: {
      'Content-Type': 'text/calendar; charset=utf-8',
      'Content-Disposition': `attachment; filename="${concert.slug}.ics"`,
    },
  });
};
