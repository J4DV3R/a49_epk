import { describe, expect, it } from 'vitest';
import { cleanYoutubeUrl, parseYoutubeId, splitTextWithYoutube, youtubeWatchUrl } from './youtube';

describe('youtube URL parser', () => {
  it('reconoce enlaces HTTPS estándar, acortados, shorts, live, embed y nocookie', () => {
    const cases = [
      'https://www.youtube.com/watch?v=ptbPFROsCjU',
      'https://youtube.com/watch?v=ptbPFROsCjU&t=42s',
      'https://m.youtube.com/watch?v=ptbPFROsCjU',
      'https://youtu.be/ptbPFROsCjU?si=abc123',
      'https://www.youtube.com/shorts/ptbPFROsCjU',
      'https://www.youtube.com/live/ptbPFROsCjU',
      'https://www.youtube.com/embed/ptbPFROsCjU',
      'https://www.youtube-nocookie.com/embed/ptbPFROsCjU',
      '  https://www.youtube.com/watch?v=ptbPFROsCjU  ',
    ];
    for (const url of cases) {
      expect(parseYoutubeId(url), url).toBe('ptbPFROsCjU');
    }
  });

  it('rechaza HTTP inseguro, dominios falsos, IDs inválidos o texto normal', () => {
    const invalid = [
      'http://www.youtube.com/watch?v=ptbPFROsCjU',
      'https://youtube.com.evil.com/watch?v=ptbPFROsCjU',
      'https://notyoutube.com/watch?v=ptbPFROsCjU',
      'https://www.youtube.com/watch?v=corto',
      'https://www.youtube.com/watch?v=demasiado_largo_12',
      'https://www.youtube.com/watch?v=abc$defghij',
      'https://bolosur.substack.com/p/a-49-la-union-ante-el-caos',
      'Hola mundo',
    ];
    for (const input of invalid) {
      expect(parseYoutubeId(input), input).toBeUndefined();
    }
  });

  it('construye y valida la URL watch canónica', () => {
    expect(youtubeWatchUrl('ptbPFROsCjU')).toBe('https://www.youtube.com/watch?v=ptbPFROsCjU');
    expect(() => youtubeWatchUrl('invalido')).toThrow(/no válido/);
  });
});

describe('splitTextWithYoutube()', () => {
  it('mantiene intacto un texto sin enlaces de YouTube', () => {
    const plain = 'Primer párrafo.\n\nSegundo párrafo con enlaces https://example.org.';
    expect(splitTextWithYoutube(plain)).toEqual([{ type: 'text', text: plain }]);
  });

  it('separa una URL de YouTube en línea propia sin alterar URLs inline dentro de frases', () => {
    const text = [
      'Escucha la entrevista completa que nos hicieron esta semana:',
      'https://www.youtube.com/watch?v=ptbPFROsCjU',
      'También puedes verla en https://www.youtube.com/watch?v=ptbPFROsCjU desde YouTube.',
    ].join('\n');

    expect(splitTextWithYoutube(text)).toEqual([
      { type: 'text', text: 'Escucha la entrevista completa que nos hicieron esta semana:' },
      {
        type: 'youtube',
        id: 'ptbPFROsCjU',
        url: 'https://www.youtube.com/watch?v=ptbPFROsCjU',
      },
      {
        type: 'text',
        text: 'También puedes verla en https://www.youtube.com/watch?v=ptbPFROsCjU desde YouTube.',
      },
    ]);
  });

  it('acepta un párrafo formado únicamente por la URL de YouTube', () => {
    expect(splitTextWithYoutube('https://youtu.be/ptbPFROsCjU')).toEqual([
      {
        type: 'youtube',
        id: 'ptbPFROsCjU',
        url: 'https://www.youtube.com/watch?v=ptbPFROsCjU',
      },
    ]);
  });
});

describe('cleanYoutubeUrl', () => {
  const watch = 'https://www.youtube.com/watch?v=ptbPFROsCjU';

  it('quita los parámetros de seguimiento al compartir', () => {
    expect(cleanYoutubeUrl('https://youtu.be/ptbPFROsCjU?si=LccZGiBsoVD3Z5JG')).toBe(watch);
    expect(cleanYoutubeUrl(`${watch}&feature=shared&pp=abc&utm_source=x`)).toBe(watch);
    expect(cleanYoutubeUrl('https://www.youtube.com/shorts/ptbPFROsCjU?si=x')).toBe(watch);
  });

  it('conserva un minuto de inicio válido y descarta uno raro', () => {
    expect(cleanYoutubeUrl('https://youtu.be/ptbPFROsCjU?si=x&t=42')).toBe(`${watch}&t=42`);
    expect(cleanYoutubeUrl(`${watch}&t=1m30s`)).toBe(`${watch}&t=1m30s`);
    expect(cleanYoutubeUrl('https://www.youtube.com/embed/ptbPFROsCjU?start=90')).toBe(
      `${watch}&t=90`,
    );
    expect(cleanYoutubeUrl(`${watch}&t=<script>`)).toBe(watch);
  });

  it('devuelve undefined si no es de YouTube', () => {
    expect(cleanYoutubeUrl('https://bolosur.substack.com/p/a-49-la-union-ante-el-caos')).toBe(
      undefined,
    );
  });

  it('el texto con un enlace compartido produce el enlace limpio', () => {
    const [segment] = splitTextWithYoutube('https://youtu.be/ptbPFROsCjU?si=abc');
    expect(segment).toEqual({ type: 'youtube', id: 'ptbPFROsCjU', url: watch });
  });
});
