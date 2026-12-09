import { describe, expect, it } from 'vitest';
import { pageView } from '@core/content/view';
import moduleDef from './index';
import { gallerySchema, galleryItemSchema, type Gallery, type GalleryItem } from './schema';
import { galleryCover, galleryPath, galleryPhotos, visibleGalleries } from './view';

const gallery = (over: Partial<Gallery> & Pick<Gallery, 'id'>): Gallery =>
  gallerySchema.parse({
    slug: over.id,
    title: { es: `Galería ${over.id}` },
    sort_order: 0,
    status: 'published',
    ...over,
  });
const item = (id: string, gallery_id: string, media_id: string, position = 0): GalleryItem =>
  galleryItemSchema.parse({ id, gallery_id, media_id, position });

describe('módulo gallery', () => {
  it('sin galerías publicadas está oculto', async () => {
    expect(await moduleDef.isVisible({ locale: 'es' })).toBe(false);
  });

  it('solo se ven las galerías publicadas, con título en el idioma y con fotos', () => {
    const galleries = [
      gallery({ id: 'con-fotos' }),
      gallery({ id: 'vacia' }),
      gallery({ id: 'borrador', status: 'draft' }),
    ];
    const items = [item('a', 'con-fotos', 'banda-directo'), item('b', 'borrador', 'banda-directo')];
    expect(visibleGalleries(galleries, items, 'es').map((g) => g.id)).toEqual(['con-fotos']);
    expect(visibleGalleries(galleries, items, 'en')).toEqual([]);
  });

  it('da las fotos en orden con su alt y su pie, y la portada (cover_id o la primera)', async () => {
    const view = await pageView('es');
    const g = gallery({ id: 'g' });
    const items = [
      item('a', 'g', 'primer-paso-malandar', 0),
      { ...item('b', 'g', 'directo-escenario', 1), caption: { es: 'Pie' } },
      item('c', 'otra', 'banda-directo', 0),
    ];
    const photos = galleryPhotos(g, items, view);
    expect(photos.map((p) => [p.id, p.caption])).toEqual([
      ['a', undefined],
      ['b', 'Pie'],
    ]);
    expect(photos.every((p) => p.image.alt.length > 0)).toBe(true);
    expect(galleryCover(g, items, view)?.asset.path).toContain('primer-paso-malandar');
    expect(galleryCover({ ...g, cover_id: 'banda-directo' }, items, view)?.asset.path).toContain(
      'banda-directo',
    );
    expect(galleryPath(g, 'es')).toBe('/galeria/g/');
  });

  it('rechaza una foto sin galería o con posición negativa', () => {
    expect(() => galleryItemSchema.parse({ id: 'x', media_id: 'm', position: 0 })).toThrow();
    expect(() => item('x', 'g', 'm', -1)).toThrow();
  });
});
