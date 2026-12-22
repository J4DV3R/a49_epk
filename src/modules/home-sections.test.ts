import { experimental_AstroContainer as AstroContainer } from 'astro/container';
import { beforeAll, describe, expect, it } from 'vitest';
import { site } from '@core/config/site';
import HomeSectionClosing from './concerts/components/HomeSectionClosing.astro';
import HomeSectionConcerts from './concerts/components/HomeSectionConcerts.astro';
import HomeSectionContact from './contact/components/HomeSectionContact.astro';
import HomeSectionMembers from './members/components/HomeSectionMembers.astro';
import HomeSectionPress from './press/components/HomeSectionPress.astro';

let container: AstroContainer;

beforeAll(async () => {
  container = await AstroContainer.create();
});

const image = { src: '/img/foto.webp', width: 1200, height: 800 };

describe('HomeSectionMembers', () => {
  it('pinta las cuatro secciones, los retratos y el slot final de El primer paso', async () => {
    const section = (id: string, title: string, count = 2) => ({
      id,
      title,
      paragraphs: Array.from({ length: count }, (_, i) => ({
        text: `Párrafo ${i + 1} de ${id}`,
        lead: i === 0,
      })),
      image,
      imageAlt: `Foto ${id}`,
    });
    const html = await container.renderToString(HomeSectionMembers, {
      props: {
        band: section('banda', 'La banda'),
        six: section('seis', 'Seis formas de\nentender la música'),
        sound: section('sonido', 'Un sonido\nen construcción', 3),
        stage: {
          ...section('escenario', 'Del ensayo\nal escenario'),
          instruments: 'Seis instrumentos',
        },
        portraits: [{ image, alt: 'Marina, voz de A-49', name: 'Marina', role: 'Voz' }],
      },
      slots: { default: '<div id="slot-press">Crónica</div>' },
    });
    expect(html).toContain('id="banda"');
    expect(html).toContain('id="seis"');
    expect(html).toContain('Seis formas de<br>entender la música');
    expect(html).toContain('id="sonido"');
    expect(html).toContain('id="escenario"');
    expect(html).toContain('Seis instrumentos');
    expect(html).toContain('Marina');
    expect(html).toContain('id="slot-press"');
  });
});

describe('HomeSectionPress', () => {
  it('pinta título, fecha, sala, crónica y cita enlazada', async () => {
    const html = await container.renderToString(HomeSectionPress, {
      props: {
        title: 'El primer paso',
        dateIso: '2026-05-01',
        dateLabel: '01-05-2026',
        venue: 'Sala Malandar',
        city: 'Sevilla',
        report: 'Texto de crónica.',
        image,
        imageAlt: 'Malandar',
        quote: {
          text: '“Cita literal”',
          citeLabel: 'Bolosur, A-49, la unión ante el caos',
          citeHref: 'https://bolosur.substack.com/p/a-49-la-union-ante-el-caos',
        },
      },
    });
    expect(html).toContain('El primer paso');
    expect(html).toContain(
      '<time datetime="2026-05-01">01-05-2026</time> · Sala Malandar, Sevilla',
    );
    expect(html).toContain('Texto de crónica.');
    expect(html).toContain('Bolosur, A-49, la unión ante el caos');
  });
});

describe('HomeSectionConcerts', () => {
  const gig = {
    date: { iso: '2026-12-04', label: '04-12-2026' },
    venue: 'Fun Club',
    city: 'Sevilla',
    tickets: { href: 'https://example.org/entradas', label: 'Entradas' },
  };

  it('no pinta nada si no hay conciertos', async () => {
    const html = await container.renderToString(HomeSectionConcerts, {
      props: { title: 'Conciertos', upcoming: [], past: [] },
    });
    expect(html.trim()).toBe('');
  });

  it('oculta Próximos sin futuros y quita Entradas en pasados', async () => {
    const html = await container.renderToString(HomeSectionConcerts, {
      props: { title: 'Conciertos', upcoming: [], past: [gig] },
    });
    expect(html).toContain('id="conciertos"');
    expect(html).not.toContain('id="gigs-next"');
    expect(html).toContain('id="gigs-past"');
    expect(html).not.toContain('https://example.org/entradas');
  });
});

describe('HomeSectionContact', () => {
  it('pinta las redes de site.social y no expone el correo en el HTML', async () => {
    const html = await container.renderToString(HomeSectionContact, {
      props: {
        title: 'Contacto y\ncontratación',
        lead: 'Escríbenos.',
        social: site.social,
        email: 'banda.ejemplo@example.com',
        image,
        imageAlt: 'A-49 en el bosque',
      },
    });
    expect(html).toContain('Contacto y<br>contratación');
    expect(html).toContain('@what.the.a49');
    expect(html).toContain('Ver correo');
    expect(html).not.toContain('banda.ejemplo@example.com');
    expect(html).not.toContain('mailto:');
  });
});

describe('HomeSectionClosing', () => {
  it('muestra próximo concierto y Entradas cuando existe', async () => {
    const withNext = await container.renderToString(HomeSectionClosing, {
      props: {
        title: 'Nos vemos en directo',
        image,
        imageAlt: 'Cierre',
        followHref: 'https://linktr.ee/what.the.a49',
        nextConcert: {
          dateLabel: '15 de enero de 2027',
          venue: 'Sala X',
          city: 'Sevilla',
          status: 'Pospuesto',
          ticketsUrl: 'https://example.org/entradas',
        },
      },
    });
    expect(withNext.replace(/<[^>]+>/g, '')).toContain(
      '15 de enero de 2027 · Sala X · Sevilla · Pospuesto',
    );
    expect(withNext).toContain('href="https://example.org/entradas"');
    expect(withNext).toContain('Síguenos');

    const withoutNext = await container.renderToString(HomeSectionClosing, {
      props: {
        title: 'Nos vemos en directo',
        image,
        imageAlt: 'Cierre',
        followHref: 'https://linktr.ee/what.the.a49',
      },
    });
    expect(withoutNext).not.toContain('Entradas');
    expect(withoutNext).toContain('Síguenos');
  });
});
