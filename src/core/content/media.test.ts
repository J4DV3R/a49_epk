import { describe, expect, it } from 'vitest';
import { mediaCreateSchema, mediaSchema } from './media';

const validImage = {
  id: 'retrato-marina',
  kind: 'image' as const,
  path: '/img/retrato-marina-800.webp',
  content_type: 'image/webp',
  width: 800,
  height: 1000,
  alt: { es: 'Marina, voz de A-49' },
  variants: [
    { path: '/img/retrato-marina-400.webp', width: 400, height: 500 },
    { path: '/img/retrato-marina-800.webp', width: 800, height: 1000 },
  ],
};

describe('mediaSchema · bw_filter (ADR-0004)', () => {
  it('acepta filtros CSS válidos (grayscale, brightness, contrast)', () => {
    for (const filter of [
      'brightness(1.02) contrast(1)',
      'brightness(.94) contrast(1.1)',
      'grayscale(100%) contrast(1.2)',
      'grayscale(1)',
    ]) {
      expect(() => mediaSchema.parse({ ...validImage, bw_filter: filter })).not.toThrow();
    }
  });

  it('rechaza cualquier otra función CSS o inyección en style', () => {
    for (const bad of [
      'url(https://evil.example/x)',
      'blur(5px)',
      'brightness(1); color: red',
      'expression(alert(1))',
      'brightness(1) drop-shadow(0 0 2px #000)',
    ]) {
      expect(() => mediaSchema.parse({ ...validImage, bw_filter: bad }), bad).toThrow();
    }
  });
});

describe('mediaSchema · variantes', () => {
  it('exige orden creciente y que la última variante coincida con path, width y height', () => {
    expect(() =>
      mediaSchema.parse({
        ...validImage,
        variants: [
          { path: '/img/retrato-marina-800.webp', width: 800, height: 1000 },
          { path: '/img/retrato-marina-400.webp', width: 400, height: 500 },
        ],
      }),
    ).toThrow(/menor a mayor/);

    expect(() =>
      mediaSchema.parse({
        ...validImage,
        variants: [{ path: '/img/retrato-marina-400.webp', width: 400, height: 500 }],
      }),
    ).toThrow(/variante más grande/);
  });
});

describe('mediaCreateSchema · rutas del panel (ADR-0002 §1.2)', () => {
  it('acepta rutas de repo de imagen/documento y rechaza rutas relativas arbitrarias', () => {
    expect(() =>
      mediaCreateSchema.parse({
        kind: 'image',
        path: 'src/assets/media/2026/a1b2c3d4e5f6-ensayo.png',
        content_type: 'image/png',
        width: 800,
        height: 600,
        alt: { es: 'Ensayo en Sevilla' },
      }),
    ).not.toThrow();

    expect(() =>
      mediaCreateSchema.parse({
        kind: 'document',
        path: 'public/media/docs/rider-tecnico-v1.pdf',
        content_type: 'application/pdf',
      }),
    ).not.toThrow();

    for (const badPath of ['../etc/passwd', 'src/pages/x.ts', 'img/sin-barra.jpg']) {
      expect(() =>
        mediaCreateSchema.parse({
          kind: 'document',
          path: badPath,
          content_type: 'application/pdf',
        }),
      ).toThrow();
    }
  });
});
