import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { listConcerts, listVenues } from '@modules/concerts/schema';
import { listEpkAssets } from '@modules/epk/schema';
import { listGalleries, listGalleryItems } from '@modules/gallery/schema';
import { listMembers } from '@modules/members/schema';
import { listPosts } from '@modules/news/schema';
import { listPress } from '@modules/press/schema';
import { seedDatabase } from '../db/seed';
import { createTestDatabase, type TestDatabase } from '../db/testing';
import { DbSource } from '../repo/DbSource';
import { ContentService } from './ContentService';
import { listMedia } from './media';
import { listSections } from './sections';
import { SEED_FILES, SeedSource } from './SeedSource';

/**
 * Paridad entre los dos orígenes del contenido: las semillas cargadas en la base de datos con
 * `db:seed` deben dar a las páginas exactamente lo mismo que las semillas leídas del repositorio.
 * Si no, encender el backend cambiaría la web sin que nadie tocara el contenido.
 */
let t: TestDatabase;
let fromSeeds: ContentService;
let fromDb: ContentService;

beforeAll(async () => {
  t = await createTestDatabase();
  await seedDatabase(t.db, SEED_FILES);
  fromSeeds = new ContentService(new SeedSource());
  fromDb = new ContentService(new DbSource(() => t.db));
});
afterAll(() => t.close());

const byId = (items: readonly { id: string }[]) =>
  [...items].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));

const accessors = {
  sections: listSections,
  members: listMembers,
  concerts: listConcerts,
  press: listPress,
  epk_assets: listEpkAssets,
  galleries: listGalleries,
  gallery_items: listGalleryItems,
  posts: listPosts,
} satisfies Record<string, (service: ContentService) => Promise<{ id: string }[]>>;

describe('las semillas en la base de datos dan lo mismo que las semillas del repositorio', () => {
  it.each(Object.entries(accessors))('%s', async (_, list) => {
    const [seeds, db] = await Promise.all([list(fromSeeds), list(fromDb)]);
    expect(byId(db)).toEqual(byId(seeds));
    // Las que se ordenan al leerlas (sort_order, posición, fecha) salen en el mismo orden. Los
    // conciertos no: los ordena `splitConcerts` según la fecha.
    if (list !== listConcerts) expect(db.map((i) => i.id)).toEqual(seeds.map((i) => i.id));
  });

  it('media', async () => {
    const [seeds, db] = await Promise.all([listMedia(fromSeeds), listMedia(fromDb)]);
    expect([...db.keys()].sort()).toEqual([...seeds.keys()].sort());
    for (const [id, item] of seeds) expect(db.get(id)).toEqual(item);
  });

  it('venues', async () => {
    const [seeds, db] = await Promise.all([listVenues(fromSeeds), listVenues(fromDb)]);
    expect(Object.fromEntries(db)).toEqual(Object.fromEntries(seeds));
  });

  it('get de un registro', async () => {
    const id = 'malandar-2026-05-01';
    const { concertSchema } = await import('@modules/concerts/schema');
    expect(await fromDb.get('concerts', id, concertSchema)).toEqual(
      await fromSeeds.get('concerts', id, concertSchema),
    );
  });
});
