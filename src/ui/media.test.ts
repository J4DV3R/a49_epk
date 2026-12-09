import { describe, expect, it } from 'vitest';
import { largestPath, toStaticImage, type MediaAsset } from './media';

const sample: MediaAsset = {
  path: '/img/cartel-funclub-1000.webp',
  width: 1000,
  height: 1414,
  variants: [
    { path: '/img/cartel-funclub-500.webp', width: 500, height: 707 },
    { path: '/img/cartel-funclub-1000.webp', width: 1000, height: 1414 },
  ],
};

describe('toStaticImage()', () => {
  it('usa la variante solicitada como src cuando existe y mantiene las medidas principales', () => {
    expect(toStaticImage(sample, 500)).toEqual({
      src: '/img/cartel-funclub-500.webp',
      srcset: [
        { src: '/img/cartel-funclub-500.webp', width: 500 },
        { src: '/img/cartel-funclub-1000.webp', width: 1000 },
      ],
      width: 1000,
      height: 1414,
    });
  });

  it('usa asset.path cuando preferredWidth no coincide o no se indica', () => {
    expect(toStaticImage(sample, 1400).src).toBe('/img/cartel-funclub-1000.webp');
    expect(toStaticImage(sample).src).toBe('/img/cartel-funclub-1000.webp');
  });

  it('funciona sin variantes', () => {
    expect(toStaticImage({ path: '/img/foto.webp', width: 800, height: 600 })).toEqual({
      src: '/img/foto.webp',
      width: 800,
      height: 600,
    });
  });
});

describe('largestPath()', () => {
  it('devuelve la última variante o asset.path si no hay variantes', () => {
    expect(largestPath(sample)).toBe('/img/cartel-funclub-1000.webp');
    expect(largestPath({ path: '/img/unica.webp' })).toBe('/img/unica.webp');
  });
});
