import { describe, expect, it } from 'vitest';
import { buildYoutubeEmbedUrl, youtubeThumbnailFallbackUrl } from './youtube';

describe('reproductor YouTube bajo demanda', () => {
  it('genera la URL embed con dominio youtube-nocookie.com', () => {
    expect(buildYoutubeEmbedUrl('ptbPFROsCjU')).toBe(
      'https://www.youtube-nocookie.com/embed/ptbPFROsCjU?autoplay=1&rel=0',
    );
    expect(youtubeThumbnailFallbackUrl('ptbPFROsCjU')).toBe(
      'https://i.ytimg.com/vi/ptbPFROsCjU/hqdefault.jpg',
    );
  });

  it('rechaza identificadores inválidos o con parámetros inyectados', () => {
    expect(buildYoutubeEmbedUrl('')).toBeUndefined();
    expect(buildYoutubeEmbedUrl('abc')).toBeUndefined();
    expect(buildYoutubeEmbedUrl('ptbPFROsCjU?foo=1')).toBeUndefined();
    expect(buildYoutubeEmbedUrl('../etc/pass')).toBeUndefined();
    expect(youtubeThumbnailFallbackUrl('abc')).toBeUndefined();
  });
});
