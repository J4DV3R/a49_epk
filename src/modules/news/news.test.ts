import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestDatabase, type TestDatabase } from '@core/db/testing';
import { EventBus } from '@core/events/bus';
import type { DomainEvents } from '@core/events/types';
import { escapeXml, renderRss } from '@core/seo/rss';
import { newsRss } from './feed';
import moduleDef from './index';
import { NewsRepository } from './repository';
import { postSchema, type Post } from './schema';
import { postParagraphs, visiblePosts } from './view';

const now = new Date('2026-12-09T12:00:00+01:00');
const post = (over: Partial<Post> & Pick<Post, 'id'>): Post =>
  postSchema.parse({
    slug: over.id,
    title: { es: `Título ${over.id}` },
    body: { es: 'Texto.' },
    published_at: '2026-12-01T10:00:00+01:00',
    status: 'published',
    ...over,
  });

describe('módulo news', () => {
  it('sin noticias publicadas está oculto: sin menú, rutas, portada ni RSS', async () => {
    expect(await moduleDef.isVisible({ locale: 'es' })).toBe(false);
  });

  it('solo se ven las publicadas, con texto en el idioma y con la fecha ya llegada', () => {
    const posts = [
      post({ id: 'vieja', published_at: new Date('2026-11-01T10:00:00Z') }),
      post({ id: 'borrador', status: 'draft' }),
      post({ id: 'futura', published_at: new Date('2027-01-01T10:00:00Z') }),
      post({ id: 'sin-fecha', published_at: null }),
    ];
    expect(visiblePosts(posts, 'es', now).map((p) => p.id)).toEqual(['vieja', 'sin-fecha']);
    expect(visiblePosts(posts, 'en', now)).toEqual([]);
  });

  it('separa el texto en párrafos por líneas en blanco', () => {
    const p = post({ id: 'p', body: { es: 'Uno.\n\n  Dos\ncon salto.\r\n\r\n\n' } });
    expect(postParagraphs(p, 'es')).toEqual(['Uno.', 'Dos\ncon salto.']);
  });

  it('el RSS es RSS 2.0 válido, escapa el texto y solo lleva las noticias visibles', async () => {
    const xml = await newsRss(
      'es',
      [
        post({ id: 'una', title: { es: 'Rock & <funk>' }, excerpt: { es: 'Entradilla "corta"' } }),
        post({ id: 'otra', status: 'draft' }),
      ],
      now,
    );
    expect(xml).toMatch(/^<\?xml version="1.0" encoding="UTF-8"\?>\n<rss version="2.0"/);
    expect(xml).toContain('<link>https://whatthea49.vercel.app/noticias/</link>');
    expect(xml).toContain('href="https://whatthea49.vercel.app/noticias/rss.xml" rel="self"');
    expect(xml).toContain('<title>Rock &amp; &lt;funk&gt;</title>');
    expect(xml).toContain('<description>Entradilla &quot;corta&quot;</description>');
    expect(xml).toContain(
      '<guid isPermaLink="true">https://whatthea49.vercel.app/noticias/una/</guid>',
    );
    expect(xml).toContain('<pubDate>Tue, 01 Dec 2026 09:00:00 GMT</pubDate>');
    expect(xml.match(/<item>/g)).toHaveLength(1);
  });

  it('el RSS no publica correos', () => {
    expect(escapeXml(`a&b<c>"d"'e`)).toBe('a&amp;b&lt;c&gt;&quot;d&quot;&apos;e');
    expect(() =>
      renderRss({
        title: 'x',
        link: 'https://whatthea49.vercel.app/',
        self: 'https://whatthea49.vercel.app/rss.xml',
        description: 'escribe a banda@example.org',
        language: 'es',
        items: [],
      }),
    ).toThrow();
  });
});

describe('NewsRepository', () => {
  let t: TestDatabase;
  beforeAll(async () => {
    t = await createTestDatabase();
  });
  afterAll(() => t.close());
  beforeEach(() => t.reset());

  function repo() {
    const bus = new EventBus<DomainEvents>();
    const published = vi.fn();
    const saved = vi.fn();
    bus.on('news.published', published);
    bus.on('content.saved', saved);
    return { repo: new NewsRepository(() => t.db, { events: bus }), published, saved };
  }
  const draft = { slug: 'nueva', title: { es: 'Nueva' }, body: { es: 'Texto' }, status: 'draft' };

  it('al publicar pone la fecha y emite news.published una sola vez', async () => {
    const { repo: news, published, saved } = repo();
    const created = await news.create(draft, { userId: 'u1' });
    expect(created.published_at).toBeNull();
    expect(published).not.toHaveBeenCalled();

    const updated = await news.update(created.id, { status: 'published' }, { userId: 'u1' });
    expect(updated.published_at).toBeInstanceOf(Date);
    expect(published).toHaveBeenCalledExactlyOnceWith({
      id: created.id,
      slug: 'nueva',
      userId: 'u1',
    });

    await news.update(created.id, { title: { es: 'Otra' } });
    expect(published).toHaveBeenCalledTimes(1);
    expect(saved).toHaveBeenCalledTimes(3);
  });

  it('crear ya publicada emite news.published y respeta una fecha programada', async () => {
    const { repo: news, published } = repo();
    const at = new Date('2027-01-01T10:00:00Z');
    const created = await news.create({ ...draft, status: 'published', published_at: at });
    expect(created.published_at).toEqual(at);
    expect(published).toHaveBeenCalledTimes(1);
  });
});
