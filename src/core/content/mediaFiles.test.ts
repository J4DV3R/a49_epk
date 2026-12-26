import { statSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import type { ImageMetadata } from 'astro';
import { ContentService } from './ContentService';
import { getImage, listMedia, type Media } from './media';
import { mediaSource, publicUrl, resolveMediaFile, variantWidths } from './mediaFiles';

const original = (width: number, height: number): ImageMetadata =>
  ({ src: '/x.jpg', width, height, format: 'jpg' }) as ImageMetadata;

const uploaded: Media = {
  id: 'directo-fun-club',
  kind: 'image',
  path: 'src/assets/media/2026/a1b2c3-directo-fun-club.jpg',
  content_type: 'image/jpeg',
  width: 2400,
  height: 1600,
  alt: { es: 'A-49 en Fun Club' },
};

const render = async (_image: ImageMetadata, width: number, format: 'webp' | 'avif') =>
  `/_astro/directo.${width}.${format}`;

describe('archivos subidos desde el panel en la web', () => {
  it('anchos de las variantes: los de siempre sin pasar del original', () => {
    expect(variantWidths(2400)).toEqual([400, 800, 1400, 2000]);
    expect(variantWidths(1000)).toEqual([400, 800, 1000]);
    expect(variantWidths(800)).toEqual([400, 800]);
    expect(variantWidths(300)).toEqual([300]);
  });

  it('una imagen subida pasa a sus variantes WebP y AVIF, y recuerda su original', async () => {
    const resolved = await resolveMediaFile(uploaded, async () => original(2400, 1600), render);
    expect(resolved.variants).toEqual([
      {
        path: '/_astro/directo.400.webp',
        width: 400,
        height: 267,
        avif: '/_astro/directo.400.avif',
      },
      {
        path: '/_astro/directo.800.webp',
        width: 800,
        height: 533,
        avif: '/_astro/directo.800.avif',
      },
      {
        path: '/_astro/directo.1400.webp',
        width: 1400,
        height: 933,
        avif: '/_astro/directo.1400.avif',
      },
      {
        path: '/_astro/directo.2000.webp',
        width: 2000,
        height: 1333,
        avif: '/_astro/directo.2000.avif',
      },
    ]);
    expect(resolved).toMatchObject({
      path: '/_astro/directo.2000.webp',
      width: 2000,
      height: 1333,
    });
    expect(resolved.alt).toEqual(uploaded.alt);
    expect(mediaSource(resolved)).toBe(uploaded.path);
  });

  it('si la imagen no está en el repositorio, el build falla (nunca una foto rota)', async () => {
    await expect(resolveMediaFile(uploaded, async () => undefined, render)).rejects.toThrow(
      'directo-fun-club',
    );
  });

  it('un archivo que aún no está en esta rama se deja fuera si nada lo usa', async () => {
    const seeded: Media = {
      id: 'logo',
      kind: 'image',
      path: '/img/logo-1080.webp',
      content_type: 'image/webp',
      width: 1080,
      height: 1080,
      alt: { es: 'A-49' },
    };
    const service = new ContentService({
      list: async <T>() => [uploaded, seeded] as T[],
      get: async <T>(_c: string, id: string) =>
        ([uploaded, seeded].find((m) => m.id === id) ?? null) as T | null,
    });
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const media = await listMedia(service);
    expect([...media.keys()]).toEqual(['logo']);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('directo-fun-club'));
    warn.mockRestore();
    // Si una página lo necesita, falla ella.
    await expect(getImage('directo-fun-club', service)).rejects.toThrow('directo-fun-club');
  });

  it.each(['/media/docs/a49-dossier.pdf', 'public/media/docs/dossier-a-49-v1.pdf'])(
    'el dossier anterior (%s) pasa al nuevo, con su tamaño real',
    async (path) => {
      const old: Media = {
        id: 'dossier',
        kind: 'document',
        path,
        content_type: 'application/pdf',
        size: 15678414,
      };
      const file = await resolveMediaFile(old);
      expect(file.path).toBe('/media/docs/dossier-a49.pdf');
      expect(file.size).toBe(statSync('public/media/docs/dossier-a49.pdf').size);
    },
  );

  it('un documento subido se sirve en /media/docs/…; las de public/img no cambian', async () => {
    const doc: Media = {
      id: 'rider',
      kind: 'document',
      path: 'public/media/docs/rider-tecnico-v8.pdf',
      content_type: 'application/pdf',
      size: 1000,
    };
    const resolvedDoc = await resolveMediaFile(doc);
    expect(resolvedDoc.path).toBe('/media/docs/rider-tecnico-v8.pdf');
    expect(mediaSource(resolvedDoc)).toBe('public/media/docs/rider-tecnico-v8.pdf');

    const seeded: Media = { ...uploaded, path: '/img/logo.jpg' };
    expect(await resolveMediaFile(seeded)).toBe(seeded);
    expect(mediaSource(seeded)).toBe('public/img/logo.jpg');
    expect(publicUrl('public/media/docs/a-v1.pdf')).toBe('/media/docs/a-v1.pdf');
  });
});
