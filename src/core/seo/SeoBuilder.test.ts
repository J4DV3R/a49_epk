import { experimental_AstroContainer as AstroContainer } from 'astro/container';
import { describe, expect, it } from 'vitest';
import { site } from '@core/config/site';
import { JsonLdFactory } from './jsonld/factory';
import Seo from './Seo.astro';
import { SeoBuilder, type HeadTag } from './SeoBuilder';
import type { SeoInput } from './types';

const home: SeoInput = {
  title: 'A-49 · Rock alternativo, flamenco y funk desde Sevilla',
  description:
    'A-49 es una banda de Sevilla formada por seis músicos. Rock alternativo, flamenco y funk.',
  locale: 'es',
  path: '/',
};

const attrsOf = (tags: readonly HeadTag[]) => tags.map((t) => ({ [t.tag]: t.attrs }));

describe('SeoBuilder', () => {
  it('reproduce el head de la portada de main', () => {
    const head = SeoBuilder.from(home).build();
    expect(head.title).toBe('A-49 · Rock alternativo, flamenco y funk desde Sevilla');
    expect(attrsOf(head.tags)).toEqual([
      { meta: { name: 'description', content: home.description } },
      { meta: { property: 'og:type', content: 'website' } },
      {
        meta: {
          property: 'og:title',
          content: 'A-49 · Rock alternativo, flamenco y funk desde Sevilla',
        },
      },
      { meta: { property: 'og:site_name', content: 'A-49' } },
      { meta: { property: 'og:description', content: home.description } },
      { link: { rel: 'canonical', href: 'https://whatthea49.vercel.app/' } },
      { meta: { property: 'og:url', content: 'https://whatthea49.vercel.app/' } },
      { meta: { property: 'og:image', content: 'https://whatthea49.vercel.app/og/web.jpg' } },
      { meta: { property: 'og:image:width', content: '1200' } },
      { meta: { property: 'og:image:height', content: '630' } },
      {
        meta: {
          property: 'og:image:alt',
          content: 'A-49, rock alternativo, flamenco y funk desde Sevilla',
        },
      },
      { meta: { property: 'og:locale', content: 'es_ES' } },
      { meta: { name: 'twitter:card', content: 'summary_large_image' } },
      {
        meta: {
          name: 'twitter:image:alt',
          content: 'A-49, rock alternativo, flamenco y funk desde Sevilla',
        },
      },
    ]);
    expect(head.jsonld).toBeUndefined();
  });

  it('se puede construir paso a paso (Builder)', () => {
    const head = new SeoBuilder()
      .title('Conciertos')
      .description('Próximos y anteriores')
      .path('/conciertos/')
      .type('article')
      .image({ src: '/img/cartel-funclub-1000.webp', alt: 'Cartel', width: 1000, height: 1414 })
      .noindex()
      .build();
    const content = (key: string) =>
      head.tags.find((t) => t.tag === 'meta' && Object.values(t.attrs).includes(key))?.attrs;
    expect(content('og:type')).toEqual({ property: 'og:type', content: 'article' });
    expect(content('og:image')).toEqual({
      property: 'og:image',
      content: 'https://whatthea49.vercel.app/img/cartel-funclub-1000.webp',
    });
    expect(content('robots')).toEqual({ name: 'robots', content: 'noindex' });
    // noindex: sin canonical ni og:url (la 404 se sirve en cualquier ruta)
    expect(head.tags.some((t) => t.tag === 'link' && t.attrs.rel === 'canonical')).toBe(false);
    expect(content('og:url')).toBeUndefined();
  });

  it('sin traducción no publica hreflang', () => {
    const head = SeoBuilder.from({ ...home, alternates: { es: '/' } }).build();
    expect(head.tags.some((t) => t.tag === 'link' && t.attrs.rel === 'alternate')).toBe(false);
    expect(
      head.tags.some((t) => 'property' in t.attrs && t.attrs.property === 'og:locale:alternate'),
    ).toBe(false);
  });

  it('con la página en los dos idiomas publica hreflang recíproco y x-default', () => {
    const head = SeoBuilder.from({
      ...home,
      path: '/conciertos/',
      alternates: { es: '/conciertos/', en: '/en/gigs/' },
    }).build();
    const links = head.tags.filter((t) => t.tag === 'link' && t.attrs.rel === 'alternate');
    expect(links.map((t) => t.attrs)).toEqual([
      { rel: 'alternate', hreflang: 'es', href: 'https://whatthea49.vercel.app/conciertos/' },
      { rel: 'alternate', hreflang: 'en', href: 'https://whatthea49.vercel.app/en/gigs/' },
      {
        rel: 'alternate',
        hreflang: 'x-default',
        href: 'https://whatthea49.vercel.app/conciertos/',
      },
    ]);
    expect(head.tags).toContainEqual({
      tag: 'meta',
      attrs: { property: 'og:locale:alternate', content: 'en_GB' },
    });
  });

  it('la página en inglés se enlaza consigo misma y con la española', () => {
    const builder = SeoBuilder.from({
      ...home,
      locale: 'en',
      path: '/en/gigs/',
      alternates: { es: '/conciertos/' },
      image: { src: '/og-image.jpg', alt: 'A-49', width: 1200, height: 630 },
    });
    const head = builder.build();
    expect(head.tags).toContainEqual({
      tag: 'meta',
      attrs: { property: 'og:locale', content: 'en_GB' },
    });
    expect(head.tags.filter((t) => t.tag === 'link' && t.attrs.rel === 'alternate')).toHaveLength(
      3,
    );
  });

  it('en inglés, sin imagen propia exige el alt de la imagen OG en inglés', () => {
    expect(() => SeoBuilder.from({ ...home, locale: 'en', path: '/en/' }).build()).toThrow(
      /alt de la imagen OG en "en"/,
    );
  });

  it('valida la entrada', () => {
    expect(() => SeoBuilder.from({ ...home, title: ' ' }).build()).toThrow(/título/);
    expect(() => SeoBuilder.from({ ...home, description: '' }).build()).toThrow(/descripción/);
    expect(() => SeoBuilder.from({ ...home, path: 'conciertos/' }).build()).toThrow(/ruta/);
    expect(() =>
      SeoBuilder.from({ ...home, alternates: { es: '/otra/', en: '/en/' } }).build(),
    ).toThrow(/no es la ruta de la página/);
  });

  it('nunca publica un correo ni "A-49 Sevilla" en el head', () => {
    expect(() => SeoBuilder.from({ ...home, description: 'Escribe a x@y.com' }).build()).toThrow(
      /correo/,
    );
    expect(() => SeoBuilder.from({ ...home, title: 'A-49 Sevilla' }).build()).toThrow(/autovía/);
    expect(() => SeoBuilder.from({ ...home, title: 'A–49 Sevilla' }).build()).toThrow(/autovía/);
    expect(() =>
      SeoBuilder.from({
        ...home,
        image: { src: '/img/a49rockband.jpg', alt: 'A-49', width: 1, height: 1 },
      }).build(),
    ).toThrow(/otra banda/);
  });

  it('solo rutas internas: nada de protocol-relative ni URL de otra web', () => {
    for (const path of ['//otro.example', '//otro.example/', 'https://otro.example/', '/\\x']) {
      expect(() => SeoBuilder.from({ ...home, path }).build(), path).toThrow(/ruta interna/);
    }
    expect(() =>
      SeoBuilder.from({ ...home, alternates: { es: '/', en: '//otro.example/en/' } }).build(),
    ).toThrow(/alternate de "en"/);
    expect(() =>
      SeoBuilder.from({
        ...home,
        image: { src: '//otro.example/x.jpg', alt: 'A-49', width: 1, height: 1 },
      }).build(),
    ).toThrow(/ruta interna/);
  });

  it('pone la barra final de routes.ts en la ruta y en las alternates', () => {
    const head = SeoBuilder.from({
      ...home,
      path: '/conciertos',
      alternates: { es: '/conciertos/', en: '/en/gigs' },
      image: { src: '/og-image.jpg', alt: 'A-49', width: 1200, height: 630 },
    }).build();
    const hrefs = head.tags.flatMap((t) => (t.tag === 'link' ? [t.attrs.href] : []));
    expect(hrefs).toEqual([
      'https://whatthea49.vercel.app/conciertos/',
      'https://whatthea49.vercel.app/conciertos/',
      'https://whatthea49.vercel.app/en/gigs/',
      'https://whatthea49.vercel.app/conciertos/',
    ]);
  });

  it('serializa el JSON-LD de la página', () => {
    const jsonld = new JsonLdFactory({ locale: 'es' }).create('WebSite', {});
    const head = SeoBuilder.from({ ...home, jsonld: [jsonld] }).build();
    expect(JSON.parse(head.jsonld ?? '')).toEqual({ '@context': 'https://schema.org', ...jsonld });
  });

  it('la URL canónica sale de site.ts', () => {
    const other = { ...site, url: 'https://a49.example/' };
    const head = SeoBuilder.from(home, other).build();
    expect(head.tags).toContainEqual({
      tag: 'link',
      attrs: { rel: 'canonical', href: 'https://a49.example/' },
    });
  });
});

describe('<Seo>', () => {
  it('pinta el head completo con el JSON-LD como script de datos', async () => {
    const container = await AstroContainer.create();
    const jsonld = [new JsonLdFactory({ locale: 'es' }).create('MusicGroup', {})];
    const html = await container.renderToString(Seo, { props: { ...home, jsonld } });
    expect(html).toContain('<title>A-49 · Rock alternativo, flamenco y funk desde Sevilla</title>');
    expect(html).toContain('<link rel="canonical" href="https://whatthea49.vercel.app/">');
    expect(html).toContain('<meta property="og:locale" content="es_ES">');
    expect(html).toContain('<meta name="twitter:card" content="summary_large_image">');
    const script = /<script type="application\/ld\+json">(.*?)<\/script>/s.exec(html)?.[1];
    expect(JSON.parse(script ?? '')).toMatchObject({ '@type': 'MusicGroup', name: 'A-49' });
  });

  it('sin JSON-LD no pinta el script', async () => {
    const container = await AstroContainer.create();
    const html = await container.renderToString(Seo, { props: { ...home } });
    expect(html).not.toContain('application/ld+json');
  });
});
