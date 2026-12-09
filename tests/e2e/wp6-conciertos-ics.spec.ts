import { expect, test } from '@playwright/test';
import { publishingProblem } from '../../src/core/seo/guards';

const ICS_ROUTES = [
  '/conciertos.ics',
  '/conciertos/fun-club-2026-12-04.ics',
  '/conciertos/malandar-2026-05-01.ics',
];

test('feeds .ics válidos, sin cookies y sin datos prohibidos', async ({ request }) => {
  for (const path of ICS_ROUTES) {
    const response = await request.get(path);
    expect(response.status(), path).toBe(200);
    expect(response.headers()['content-type'], path).toContain('text/calendar');
    expect(response.headers()['set-cookie'], path).toBeUndefined();

    const body = await response.text();
    const withoutUid = body.replace(/^UID:.*$/gm, '');
    expect(publishingProblem(withoutUid), path).toBeUndefined();
    expect(body).toContain('BEGIN:VCALENDAR\r\n');
    expect(body).toContain('BEGIN:VEVENT\r\n');
    expect(body).toContain('DTSTART');
    expect(body).toContain('SUMMARY:');
    expect(body).toContain('END:VCALENDAR\r\n');
  }

  const feed = await (await request.get('/conciertos.ics')).text();
  expect(feed).toContain('UID:fun-club-2026-12-04@');
  expect(feed).toContain('UID:malandar-2026-05-01@');
});

test('el sitemap no incluye rutas .ics', async ({ request }) => {
  const xml = await (await request.get('/sitemap-es.xml')).text();
  expect(xml).not.toContain('.ics');
});
