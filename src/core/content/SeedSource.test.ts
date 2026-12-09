import { describe, expect, it } from 'vitest';
import { z } from 'astro/zod';
import { ContentService } from './ContentService';
import { getImage } from './media';
import { listSections } from './sections';
import { SEED_FILES, SeedSource } from './SeedSource';
import { listMembers } from '@modules/members/schema';

const schema = z.object({ id: z.string(), name: z.string(), status: z.string().optional() });

const source = new SeedSource({
  bands: [
    { id: 'a', name: 'Publicada', status: 'published' },
    { id: 'b', name: 'Borrador', status: 'draft' },
    { id: 'c', name: 'Sin estado' },
  ],
  roto: [{ id: 'x', name: 3 }],
  noLista: { id: 'x' },
});

describe('SeedSource', () => {
  it('devuelve solo lo publicado (o sin estado propio), validado', async () => {
    expect((await source.list('bands', schema)).map((b) => b.id)).toEqual(['a', 'c']);
  });

  it('get() no devuelve borradores ni registros que no existen', async () => {
    expect(await source.get('bands', 'a', schema)).toEqual({
      id: 'a',
      name: 'Publicada',
      status: 'published',
    });
    expect(await source.get('bands', 'b', schema)).toBeNull();
    expect(await source.get('bands', 'z', schema)).toBeNull();
  });

  it('una colección sin archivo está vacía', async () => {
    expect(await source.list('news', schema)).toEqual([]);
    expect(await source.get('news', 'a', schema)).toBeNull();
  });

  it('un registro que no cumple el esquema falla con su colección e id', async () => {
    await expect(source.list('roto', schema)).rejects.toThrow(
      /seeds\/roto\.json, registro "x": name:/,
    );
    await expect(source.list('noLista', schema)).rejects.toThrow(/debe ser una lista/);
  });

  it('carga las semillas del repositorio por nombre de archivo', () => {
    expect(Object.keys(SEED_FILES).sort()).toEqual([
      'concerts',
      'epk_assets',
      'media',
      'members',
      'press',
      'sections',
      'venues',
    ]);
  });
});

describe('ContentService', () => {
  it('es una fachada sobre cualquier ContentSource', async () => {
    const service = new ContentService(source);
    expect(await service.list('bands', schema)).toHaveLength(2);
    expect(await service.get('bands', 'c', schema)).toMatchObject({ name: 'Sin estado' });
  });

  it('getImage() falla si el contenido apunta a una imagen que no existe', async () => {
    const service = new ContentService(new SeedSource({ media: [] }));
    await expect(getImage('no-existe', service)).rejects.toThrow(/No existe la imagen "no-existe"/);
  });

  it('ordena miembros y secciones por su orden', async () => {
    const service = new ContentService(
      new SeedSource({
        members: [
          {
            id: 'b',
            slug: 'b',
            name: 'B',
            role: { es: 'Bajo' },
            sort_order: 2,
            photo_id: 'p',
            status: 'published',
          },
          {
            id: 'a',
            slug: 'a',
            name: 'A',
            role: { es: 'Voz' },
            sort_order: 1,
            photo_id: 'p',
            status: 'published',
          },
        ],
        sections: [
          { id: 'y', sort_order: 2, title: { es: 'Y' }, paragraphs: [], status: 'published' },
          { id: 'x', sort_order: 1, title: { es: 'X' }, paragraphs: [], status: 'published' },
        ],
      }),
    );
    expect((await listMembers(service)).map((m) => m.id)).toEqual(['a', 'b']);
    expect((await listSections(service)).map((s) => s.id)).toEqual(['x', 'y']);
  });
});
