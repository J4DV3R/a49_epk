import { experimental_AstroContainer as AstroContainer } from 'astro/container';
import { beforeAll, describe, expect, it } from 'vitest';
import Mention from '@modules/press/components/Mention.astro';
import type { MentionView } from '@modules/press/view';
import RichText from './RichText.astro';
import YouTubeEmbed from './YouTubeEmbed.astro';

let container: AstroContainer;

beforeAll(async () => {
  container = await AstroContainer.create();
});

describe('<YouTubeEmbed> y <RichText>', () => {
  it('sin foto usa la miniatura automática de YouTube sin aviso ni iframe en el HTML inicial', async () => {
    const html = await container.renderToString(YouTubeEmbed, {
      props: {
        id: 'ptbPFROsCjU',
        title: 'Entrevista a A-49',
        locale: 'es',
      },
    });
    expect(html).toContain('data-yt-id="ptbPFROsCjU"');
    expect(html).toContain('https://i.ytimg.com/vi/ptbPFROsCjU/maxresdefault.jpg');
    expect(html).toContain('data-yt-thumb="ptbPFROsCjU"');
    expect(html).toContain('href="https://www.youtube.com/watch?v=ptbPFROsCjU"');
    expect(html).toContain('Reproducir vídeo');
    expect(html).not.toContain('Al reproducir se carga');
    expect(html).not.toContain('<iframe');
  });

  it('con foto propia usa la imagen local en lugar de la miniatura externa de YouTube', async () => {
    const html = await container.renderToString(YouTubeEmbed, {
      props: {
        id: 'ptbPFROsCjU',
        title: 'Entrevista a A-49',
        poster: {
          image: { src: '/img/foto.webp', width: 1200, height: 675 },
          alt: 'Portada local',
        },
        locale: 'es',
      },
    });
    expect(html).toContain('src="/img/foto.webp"');
    expect(html).not.toContain('i.ytimg.com');
  });

  it('RichText conserva texto plano y convierte una URL de YouTube en su línea en reproductor', async () => {
    const plain = await container.renderToString(RichText, {
      props: {
        text: 'Texto normal de la banda.',
        title: 'Banda',
        locale: 'es',
        reveal: true,
        lead: true,
      },
    });
    expect(plain).toContain('<p class="reveal lead">Texto normal de la banda.</p>');
    expect(plain).not.toContain('yt-wrap');

    const rich = await container.renderToString(RichText, {
      props: {
        text: 'Presentación previa.\nhttps://www.youtube.com/watch?v=ptbPFROsCjU',
        title: 'Entrevista',
        locale: 'es',
        reveal: true,
      },
    });
    expect(rich).toContain('<p class="reveal">Presentación previa.</p>');
    expect(rich).toContain('data-yt-id="ptbPFROsCjU"');
    expect(rich).not.toContain('<iframe');
  });

  it('Mention en prensa renderiza el reproductor bajo demanda si la URL es de YouTube', async () => {
    const mention: MentionView = {
      id: 'entrevista-yt',
      outlet: 'Canal Sevilla',
      title: 'Entrevista a A-49',
      subtitle: undefined,
      href: 'https://www.youtube.com/watch?v=ptbPFROsCjU',
      youtubeId: 'ptbPFROsCjU',
      citeLabel: 'Canal Sevilla, Entrevista a A-49',
      date: undefined,
      quote: undefined,
      photo: undefined,
    };
    const html = await container.renderToString(Mention, {
      props: { mention, locale: 'es' },
    });
    expect(html).toContain('data-yt-id="ptbPFROsCjU"');
    expect(html).toContain('Canal Sevilla');
    expect(html).toContain('Entrevista a A-49');
    expect(html).not.toContain('<iframe');
  });
});
