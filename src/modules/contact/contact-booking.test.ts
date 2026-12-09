import { experimental_AstroContainer as AstroContainer } from 'astro/container';
import type { APIContext, APIRoute } from 'astro';
import { solveChallenge, type Challenge } from 'altcha-lib';
import { deriveKey } from 'altcha-lib/algorithms/pbkdf2';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { setCaptcha } from '@core/adapters/captcha';
import { AltchaCaptcha } from '@core/adapters/captcha/AltchaCaptcha';
import { MemoryReplayStore } from '@core/adapters/captcha/replay';
import { MemoryMailAdapter, setMailAdapter } from '@core/adapters/mail';
import { setMailAddressesOverride } from '@core/adapters/mail/config';
import { setCapabilitiesOverride } from '@core/capabilities';
import type { Database } from '@core/db/client';
import { createTestDatabase, type TestDatabase } from '@core/db/testing';
import * as bookingRoute from '../../pages/api/booking';
import * as contactRoute from '../../pages/api/contact';
import BookingForm from '../booking/components/BookingForm.astro';
import bookingModule from '../booking/index';
import { normalizeBookingDate } from '../booking/schema';
import ContactForm from './components/ContactForm.astro';

const ORIGIN = 'https://a49.test';
let t: TestDatabase;
let memMail: MemoryMailAdapter;
let captcha: AltchaCaptcha;
let container: AstroContainer;

vi.mock('@core/db', () => ({
  isDatabaseConfigured: () => true,
  getDb: (): Database => t.db,
}));

async function solveChallengeB64(challenge: Challenge): Promise<string> {
  const solution = await solveChallenge({ challenge, deriveKey });
  if (!solution) throw new Error('no challenge solution');
  return Buffer.from(JSON.stringify({ challenge, solution })).toString('base64');
}

async function callPost(handler: APIRoute, path: string, body: unknown, ip = '198.51.100.1') {
  const url = new URL(`${ORIGIN}${path}`);
  const request = new Request(url, {
    method: 'POST',
    headers: {
      origin: ORIGIN,
      'sec-fetch-site': 'same-origin',
      'content-type': 'application/json',
    },
    body: JSON.stringify(body),
  });
  return handler({
    request,
    url,
    clientAddress: ip,
    params: {},
    locals: { principal: null },
  } as unknown as APIContext);
}

beforeAll(async () => {
  t = await createTestDatabase();
  container = await AstroContainer.create();
});
afterAll(() => t.close());

beforeEach(async () => {
  await t.reset();
  memMail = new MemoryMailAdapter();
  captcha = new AltchaCaptcha({
    hmacKey: 'test-hmac-key',
    replay: new MemoryReplayStore(),
    cost: 1,
    counter: [1, 10],
  });
  setMailAdapter(memMail);
  setCaptcha(captcha);
  setCapabilitiesOverride({ mail: true });
  setMailAddressesOverride({ from: 'web@a49.test', to: 'banda@a49.test' });
});

afterEach(() => {
  setCapabilitiesOverride(undefined);
  setMailAddressesOverride(undefined);
  setMailAdapter(undefined);
  setCaptcha(undefined);
});

describe('contacto y contratación (CU-06, CU-07, RF-32, RF-33)', () => {
  it('oculta formularios y módulo booking con mail=false y los muestra con mail=true', async () => {
    setCapabilitiesOverride({ mail: false });
    expect(await bookingModule.isVisible({ locale: 'es' })).toBe(false);
    expect(await container.renderToString(ContactForm, { props: { locale: 'es' } })).not.toContain(
      '<form',
    );
    expect(await container.renderToString(BookingForm, { props: { locale: 'es' } })).not.toContain(
      '<form',
    );

    setCapabilitiesOverride({ mail: true });
    expect(await bookingModule.isVisible({ locale: 'es' })).toBe(true);
    expect(await container.renderToString(ContactForm, { props: { locale: 'es' } })).toContain(
      'data-endpoint="/api/contact"',
    );
    expect(await container.renderToString(BookingForm, { props: { locale: 'es' } })).toContain(
      'data-endpoint="/api/booking"',
    );
  });

  it('valida fechas de contratación en DD-MM-AAAA y rechaza imposibles', () => {
    expect(normalizeBookingDate('15-05-2026')).toBe('15-05-2026');
    expect(normalizeBookingDate('2026-05-15')).toBe('15-05-2026');
    expect(normalizeBookingDate('31-02-2026')).toBeNull();
  });

  it('POST /api/contact envía correo con Reply-To, bloquea replay ALTCHA y silencia honeypot', async () => {
    const token = await solveChallengeB64(await captcha.createChallenge());
    const validPayload = {
      name: 'Lucía',
      email: 'lucia@example.test',
      subject: 'Duda técnica',
      message: 'Hola A-49, nos gustaría contactar con vosotros.',
      privacy_accepted: true,
      altcha: token,
    };

    const ok = await callPost(contactRoute.POST, '/api/contact', validPayload, '198.51.100.10');
    expect(ok.status).toBe(200);
    expect(memMail.sent).toHaveLength(1);
    expect(memMail.sent[0]?.to).toBe('banda@a49.test');
    expect(memMail.sent[0]?.replyTo).toBe('lucia@example.test');
    expect(memMail.sent[0]?.text).toContain('Lucía');

    // Replay ALTCHA rechazado
    const replay = await callPost(contactRoute.POST, '/api/contact', validPayload, '198.51.100.11');
    expect(replay.status).toBe(400);
    expect(memMail.sent).toHaveLength(1);

    // Honeypot rellenado -> 202 silencioso sin enviar correo
    const spam = await callPost(
      contactRoute.POST,
      '/api/contact',
      { ...validPayload, altcha: undefined, website: 'https://spam.example' },
      '198.51.100.12',
    );
    expect(spam.status).toBe(202);
    expect(memMail.sent).toHaveLength(1);

    // Con mail=false responde 503
    setCapabilitiesOverride({ mail: false });
    const off = await callPost(contactRoute.POST, '/api/contact', validPayload, '198.51.100.13');
    expect(off.status).toBe(503);
  });

  it('POST /api/booking envía correo a la banda + acuse al promotor sin guardar en BD', async () => {
    const token = await solveChallengeB64(await captcha.createChallenge());
    const res = await callPost(
      bookingRoute.POST,
      '/api/booking',
      {
        name: 'Carlos Promotor',
        email: 'promotor@sala.test',
        organization: 'Sala Sevilla',
        event_date: '22-11-2026',
        venue_or_city: 'Sevilla',
        details: 'Queremos proponeros fecha en noviembre en Sevilla.',
        privacy_accepted: true,
        altcha: token,
      },
      '198.51.100.20',
    );

    expect(res.status).toBe(200);
    expect(memMail.sent).toHaveLength(2);
    expect(memMail.sent[0]?.to).toBe('banda@a49.test');
    expect(memMail.sent[0]?.replyTo).toBe('promotor@sala.test');
    expect(memMail.sent[0]?.text).toContain('22-11-2026');
    expect(memMail.sent[1]?.to).toBe('promotor@sala.test');
    expect(memMail.sent[1]?.text).toContain('22-11-2026');

    const auditCount = await t.client.query<{ c: string }>(
      'select count(*)::text as c from audit_log',
    );
    expect(auditCount.rows[0]?.c).toBe('0');
  });
});
