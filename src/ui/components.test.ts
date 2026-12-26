import { experimental_AstroContainer as AstroContainer } from 'astro/container';
import { z } from 'astro/zod';
import { beforeAll, describe, expect, it } from 'vitest';
import { site } from '@core/config/site';
import { localized } from '@core/content/localized';
import BaseLayout from '../layouts/BaseLayout.astro';
import Button from './Button.astro';
import Chip from './Chip.astro';
import EventList from './EventList.astro';
import Field from './form/Field.astro';
import FieldFactory from './form/FieldFactory.astro';
import Footer from './Footer.astro';
import { fieldsFromSchema, type FieldSpec } from './form/fields';
import Hero from './Hero.astro';
import MailReveal from './MailReveal.astro';
import Menu from './Menu.astro';
import Photo from './Photo.astro';
import Rays from './Rays.astro';
import SideNav from './SideNav.astro';
import ThemeToggle from './ThemeToggle.astro';
import { raysPath } from './rays';

let container: AstroContainer;

beforeAll(async () => {
  container = await AstroContainer.create();
});

const image = { src: '/img/foto.webp', width: 1200, height: 800 };

describe('<MailReveal>', () => {
  it('la dirección no aparece en el HTML: ni entera, ni la "@", ni el usuario', async () => {
    const html = await container.renderToString(MailReveal, {
      props: { address: 'banda.ejemplo@example.com', id: 'correo' },
    });
    expect(html).toContain('Ver correo');
    expect(html).toMatch(/<button[^>]*type="button"[^>]*data-mail="[A-Za-z0-9+/=]+"/);
    expect(html).toContain('id="correo"');
    expect(html).not.toContain('@');
    expect(html).not.toContain('banda.ejemplo');
    expect(html).not.toContain('example.com');
    expect(html).not.toContain('mailto:');
  });
});

describe('<EventList>', () => {
  const item = {
    date: { iso: '2026-12-04', label: '04-12-2026' },
    venue: 'Sala X',
    city: 'Sevilla',
    poster: { image, href: '/img/cartel.webp', alt: 'Cartel del concierto' },
    tickets: { href: 'https://example.com/entradas', label: 'Entradas' },
  };

  it('no pinta nada sin conciertos', async () => {
    const html = await container.renderToString(EventList, {
      props: { variant: 'upcoming', label: 'Próximos', items: [] },
    });
    expect(html.trim()).toBe('');
  });

  it('pinta la fecha, el sitio, el cartel accesible y las entradas', async () => {
    const html = await container.renderToString(EventList, {
      props: { variant: 'upcoming', label: 'Próximos', items: [item] },
    });
    expect(html).toContain('<time datetime="2026-12-04"');
    expect(html).toContain('Sala X');
    expect(html).toContain('data-lightbox');
    expect(html).toContain('aria-label="Ver el cartel del concierto en Sala X"');
    expect(html).toContain('href="https://example.com/entradas"');
  });

  it('con ficha, el cartel lleva a ella y no abre el visor', async () => {
    const html = await container.renderToString(EventList, {
      props: {
        variant: 'past',
        label: 'Pasados',
        items: [{ ...item, href: '/conciertos/sala-x/' }],
      },
    });
    expect(html).not.toContain('data-lightbox');
    expect(html).not.toContain('/img/cartel.webp"');
    expect(html).toMatch(
      /class="poster" href="\/conciertos\/sala-x\/" tabindex="-1" aria-hidden="true"/,
    );
  });

  it('los pasados no tienen entradas', async () => {
    const html = await container.renderToString(EventList, {
      props: { variant: 'past', label: 'Pasados', items: [item] },
    });
    expect(html).toContain('gig-group-past');
    expect(html).not.toContain('https://example.com/entradas');
  });
});

describe('<Hero>', () => {
  it('portada con el título accesible, el logo prioritario y "Desliza"', async () => {
    const html = await container.renderToString(Hero, {
      props: {
        logo: image,
        title: 'A-49 · Rock alternativo, flamenco y funk desde Sevilla',
        next: '#banda',
      },
    });
    expect(html).toContain('data-hero');
    expect(html).toMatch(/<h1[^>]*class="logo"/);
    expect(html).toMatch(/<img[^>]* alt(?:="")?[ >]/); // alt vacío: el texto va en el sr-only
    expect(html).toContain('fetchpriority="high"');
    expect(html).toContain(
      'class="sr-only">A-49 · Rock alternativo, flamenco y funk desde Sevilla',
    );
    expect(html).toMatch(/<a[^>]*href="#banda"[^>]*>[\s\S]*Desliza/);
  });
});

describe('<Menu> y <SideNav>', () => {
  const entries = [
    { href: '#banda', label: 'La banda' },
    { href: '#conciertos', label: 'Conciertos' },
  ];

  it('el menú no pinta nada sin entradas', async () => {
    const html = await container.renderToString(Menu, { props: { entries: [] } });
    expect(html).not.toContain('<dialog');
  });

  it('el menú es un diálogo con botón accesible; sigue la sección si son anclas', async () => {
    const html = await container.renderToString(Menu, { props: { entries } });
    expect(html).toMatch(/<button[^>]*aria-controls="menu"/);
    expect(html).toContain('aria-label="Menú"');
    expect(html).toMatch(/<dialog[^>]*id="menu"/);
    expect(html).toContain('data-spy');
    expect(html).toContain('aria-label="Cerrar"');
  });

  it('con páginas, marca la actual y no sigue secciones', async () => {
    const html = await container.renderToString(Menu, {
      props: {
        entries: [
          { href: '/', label: 'Inicio', current: true },
          { href: '/epk', label: 'EPK' },
        ],
      },
    });
    expect(html).toContain('aria-current="page"');
    expect(html).not.toContain('data-spy');
  });

  it('las rayas laterales son una navegación con nombre', async () => {
    const html = await container.renderToString(SideNav, { props: { entries } });
    expect(html).toMatch(/<nav[^>]*aria-label="Secciones"[^>]*data-spy/);
    expect(html).toContain('href="#conciertos"');
  });
});

describe('<Photo>, <Rays> y <Button>', () => {
  it('la foto enmarcada con barrido y parallax', async () => {
    const html = await container.renderToString(Photo, {
      props: { image, alt: 'La banda', ratio: '3:2', frame: true, reveal: 'wipe', media: true },
    });
    expect(html).toMatch(/class="[^"]*\bmedia\b[^"]*\bclip\b[^"]*\bframed\b/);
    expect(html).toContain('data-parallax="0.06"');
    expect(html).toContain('ratio-3-2');
    expect(html).toContain('loading="lazy"');
    expect(html).toContain('alt="La banda"');
  });

  it('los rayos son un único trazado decorativo', async () => {
    const html = await container.renderToString(Rays, { props: { placement: 'below' } });
    expect(html).toContain('aria-hidden="true"');
    expect(html).toContain(raysPath());
    expect(html.match(/<path/g)).toHaveLength(1);
  });

  it('el botón es un enlace con href y un <button> sin él', async () => {
    const link = await container.renderToString(Button, {
      props: { href: 'https://example.com', external: true },
      slots: { default: 'Entradas' },
    });
    expect(link).toMatch(/<a[^>]*class="btn"[^>]*target="_blank"[^>]*rel="noopener"/);
    const button = await container.renderToString(Button, {
      props: { variant: 'ghost' },
      slots: { default: 'Copiar' },
    });
    expect(button).toMatch(/<button[^>]*type="button"[^>]*class="btn btn-ghost"/);
  });
});

describe('<Field> y <FieldFactory>', () => {
  const schema = z.object({
    title: z.string().min(2).max(80),
    kind: z.enum(['concierto', 'festival']),
    summary: localized(z.string()),
    consent: z.literal(true),
  });
  const fields = fieldsFromSchema(schema);
  const texts = {
    label: (spec: FieldSpec) => `Etiqueta ${spec.name}`,
    hint: (spec: FieldSpec) => (spec.name === 'title' ? 'Ayuda' : undefined),
    option: (_: FieldSpec, option: string) => option.toUpperCase(),
  };
  const render = (index: number) =>
    container.renderToString(Field, {
      props: {
        spec: fields[index],
        texts,
        values: { kind: 'festival' },
        errors: { title: 'Obligatorio' },
      },
    });

  it('texto: etiqueta asociada, límites y ayuda y error enlazados', async () => {
    const html = await render(0);
    expect(html).toContain('<label for="f-title">Etiqueta title</label>');
    expect(html).toMatch(/<input[^>]*type="text"[^>]*id="f-title"[^>]*name="title"/);
    expect(html).toMatch(/required[^>]*minlength="2"[^>]*maxlength="80"/);
    expect(html).toContain('aria-describedby="f-title-hint f-title-error"');
    expect(html).toContain('aria-invalid="true"');
    expect(html).toContain('<p class="field-error" id="f-title-error">Obligatorio</p>');
  });

  it('select con la opción elegida y sus textos', async () => {
    const html = await render(1);
    expect(html).toMatch(/<option value="festival" selected>FESTIVAL<\/option>/);
    expect(html).not.toContain('<option value=""');
  });

  it('dos idiomas: solo en español, como un campo con la etiqueta y el error del grupo', async () => {
    const html = await container.renderToString(Field, {
      props: { spec: fields[2], texts, errors: { summary: 'Obligatorio' } },
    });
    expect(html).not.toContain('<fieldset');
    expect(html).toContain('<label for="f-summary-es">Etiqueta summary</label>');
    expect(html).toMatch(/<input[^>]*id="f-summary-es"[^>]*name="summary.es"[^>]*required/);
    expect(html).toContain('aria-describedby="f-summary-es-error"');
    expect(html).not.toContain('summary.en');
  });

  it('punto de extensión: con más idiomas, un fieldset etiquetado con texts.language', async () => {
    const [multi] = fieldsFromSchema(z.object({ summary: localized(z.string()) }), {
      locales: ['es', 'en'],
    });
    const html = await container.renderToString(Field, {
      props: { spec: multi, texts: { ...texts, language: (l: string) => `Idioma ${l}` } },
    });
    expect(html).toContain('<legend>Etiqueta summary</legend>');
    expect(html).toContain('<label for="f-summary-es">Idioma es</label>');
    expect(html).toContain('<label for="f-summary-en">Idioma en</label>');
    await expect(
      container.renderToString(Field, { props: { spec: multi, texts } }),
    ).rejects.toThrow(/texts.language/);
  });

  it('casilla obligatoria (consentimiento)', async () => {
    const html = await render(3);
    expect(html).toMatch(
      /<input type="checkbox" id="f-consent" name="consent" value="true" required/,
    );
  });

  it('FieldFactory toma las etiquetas de i18n y falla si falta alguna', async () => {
    await expect(
      container.renderToString(FieldFactory, { props: { schema, labels: 'ui.no.existe' } }),
    ).rejects.toThrow();
  });
});

describe('<BaseLayout>', () => {
  it('head con la clase .js solo hasta 2000 px de alto, salto al contenido y pie', async () => {
    const html = await container.renderToString(BaseLayout, {
      props: { seo: { title: 'A-49', description: 'Banda', locale: 'es', path: '/' } },
      slots: { default: '<p>Contenido</p>' },
    });
    expect(html).toContain('<html lang="es">');
    expect(html).toContain(
      "if (window.innerHeight <= 2000) document.documentElement.classList.add('js');",
    );
    expect(html).toMatch(/<a class="skip-link" href="#contenido">Ir al contenido<\/a>/);
    expect(html).toMatch(/<main id="contenido">\s*<p>Contenido<\/p>\s*<\/main>/);
    expect(html).toContain('class="site-footer"');
    expect(html).toContain('id="poster-view"');
    // Sin secciones ni menú no hay rayas ni menú (ni sus scripts).
    expect(html).not.toContain('data-spy');
    expect(html).not.toContain('menu-toggle');
  });

  it('head de SeoBuilder: canonical con barra final y sin duplicar etiquetas', async () => {
    const html = await container.renderToString(BaseLayout, {
      props: {
        seo: { title: 'Conciertos', description: 'Fechas', locale: 'es', path: '/conciertos' },
      },
    });
    expect(html).toContain(
      '<link rel="canonical" href="https://whatthea49.vercel.app/conciertos/">',
    );
    expect(html.match(/<title>/g)).toHaveLength(1);
    expect(html.match(/name="description"/g)).toHaveLength(1);
  });

  it('las guardas de SeoBuilder paran un correo en el head', async () => {
    await expect(
      container.renderToString(BaseLayout, {
        props: {
          seo: { title: 'A-49', description: 'Escribe a x@example.com', locale: 'es', path: '/' },
        },
      }),
    ).rejects.toThrow(/correo/);
  });

  it('el pie y las tarjetas toman el nombre de las redes de site.social', async () => {
    const footer = await container.renderToString(Footer);
    for (const { label, url } of site.social) {
      expect(footer).toContain(`href="${url}"`);
      expect(footer).toMatch(new RegExp(`>\\s*${label}\\s*</a>`));
    }
    const [instagram] = site.social;
    const chip = await container.renderToString(Chip, { props: { profile: instagram } });
    expect(chip).toContain('<span class="k">Instagram</span>');
    expect(chip).toMatch(
      /href="https:\/\/www.instagram.com\/what.the.a49\/"[^>]*>@what.the.a49<\/a>/,
    );
  });

  it('ThemeToggle se pinta oculto sin JS con etiquetas de modo blanco y oscuro', async () => {
    const html = await container.renderToString(ThemeToggle, { props: { locale: 'es' } });
    expect(html).toContain('id="theme-toggle"');
    expect(html).toContain('hidden');
    expect(html).toContain('data-label-to-light="Cambiar a modo blanco"');
    expect(html).toContain('data-label-to-dark="Cambiar a modo oscuro"');
  });
});
