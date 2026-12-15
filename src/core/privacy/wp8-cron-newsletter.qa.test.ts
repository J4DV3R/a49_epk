import { experimental_AstroContainer as AstroContainer } from 'astro/container';
import type { APIContext } from 'astro';
import { eq } from 'drizzle-orm';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { setCapabilitiesOverride } from '@core/capabilities';
import { createTestDatabase, type TestDatabase } from '@core/db/testing';
import { homeJsonLd } from '@core/seo/home';
import { sitemapEntries } from '@core/seo/sitemap';
import { registry } from '@modules/index';
import NewsletterForm from '../../modules/newsletter/components/NewsletterForm.astro';
import { createDailyCronHandler } from '../../pages/api/cron/daily';
import { rateLimits } from '../db/schema';

let t: TestDatabase;
let container: AstroContainer;

beforeAll(async () => {
  t = await createTestDatabase();
  container = await AstroContainer.create();
});
afterAll(() => t.close());

beforeEach(async () => {
  await t.reset();
});

afterEach(() => {
  setCapabilitiesOverride(undefined);
});

describe('QA WP8 · cron diario e invisibilidad con correo apagado', () => {
  it('cron diario exige Bearer CRON_SECRET válido y ejecuta purgas + publicación', async () => {
    const now = new Date('2026-12-10T03:00:00Z');
    await t.db.insert(rateLimits).values({
      bucket: 'contact',
      ip_hash: 'expired-ip',
      window_start: new Date(now.getTime() - 48 * 60 * 60 * 1000),
    });

    let publishCalls = 0;
    const handler = createDailyCronHandler({
      getSecret: () => 'cron-secret-test',
      getDb: () => t.db,
      backendEnabled: () => true,
      publish: async () => {
        publishCalls += 1;
        return { status: 'published', at: now };
      },
      now: () => now,
    });

    const url = new URL('https://a49.test/api/cron/daily');
    const invoke = (auth?: string) =>
      handler({
        request: new Request(url, {
          method: 'GET',
          headers: auth ? { authorization: auth } : {},
        }),
        url,
        clientAddress: '127.0.0.1',
        params: {},
        locals: { principal: null },
      } as unknown as APIContext);

    const noAuth = await invoke();
    expect(noAuth.status).toBe(401);
    expect(publishCalls).toBe(0);

    const wrongAuth = await invoke('Bearer wrong-secret');
    expect(wrongAuth.status).toBe(401);

    const ok = await invoke('Bearer cron-secret-test');
    expect(ok.status).toBe(200);
    const body = (await ok.json()) as {
      ok: boolean;
      publish: string;
      purged: { deleted: number }[];
    };
    expect(body.ok).toBe(true);
    expect(body.publish).toBe('published');
    expect(
      await t.db.select().from(rateLimits).where(eq(rateLimits.bucket, 'contact')),
    ).toHaveLength(0);

    const missingSecret = createDailyCronHandler({
      getSecret: () => '',
      getDb: () => t.db,
    });
    const unavail = await missingSecret({
      request: new Request(url, { method: 'GET' }),
      url,
      clientAddress: '127.0.0.1',
      params: {},
      locals: { principal: null },
    } as unknown as APIContext);
    expect(unavail.status).toBe(503);
  });

  it('con mail=false ni booking ni newsletter son visibles en registro, portada, sitemap ni JSON-LD', async () => {
    setCapabilitiesOverride({ mail: false });
    const visible = await registry.visible({ locale: 'es' });
    const keys = visible.map((m) => m.key);
    expect(keys).not.toContain('booking');
    expect(keys).not.toContain('newsletter');

    const entries = await sitemapEntries(registry, 'es');
    expect(entries.map((e) => e.path).join(',')).not.toMatch(/booking|newsletter|contratacion/);

    const jsonld = await homeJsonLd({ locale: 'es', now: new Date('2026-12-10T10:00:00Z') });
    expect(JSON.stringify(jsonld)).not.toMatch(/newsletter|booking/i);
    expect(
      await container.renderToString(NewsletterForm, { props: { locale: 'es' } }),
    ).not.toContain('<form');

    setCapabilitiesOverride({ mail: true });
    expect(await container.renderToString(NewsletterForm, { props: { locale: 'es' } })).toContain(
      'data-endpoint="/api/newsletter"',
    );
  });
});
