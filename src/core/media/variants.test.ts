import { describe, expect, it } from 'vitest';
import { IMAGE_VARIANTS, pictureProps } from './variants';

describe('variantes de imagen', () => {
  it('cada preset tiene anchos crecientes, sin duplicados, y un sizes', () => {
    for (const [name, variant] of Object.entries(IMAGE_VARIANTS)) {
      const sorted = [...new Set(variant.widths)].sort((a, b) => a - b);
      expect(variant.widths, name).toEqual(sorted);
      expect(variant.widths.length, name).toBeGreaterThan(0);
      expect(variant.sizes.trim(), name).not.toBe('');
    }
  });

  it('da las props de <Picture> en AVIF y WebP, con WebP de respaldo', () => {
    const props = pictureProps('wide');
    expect(props).toEqual({
      widths: [800, 1400, 2000],
      sizes: '100vw',
      formats: ['avif', 'webp'],
      fallbackFormat: 'webp',
      quality: 80,
    });
    props.widths.push(1);
    expect(IMAGE_VARIANTS.wide.widths).toEqual([800, 1400, 2000]);
  });
});
