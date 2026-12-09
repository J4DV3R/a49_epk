import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { concerts, members, settings, venues } from './schema';
import { loadSeedFiles, SEED_TABLES, SeedError, seedDatabase } from './seed';
import { createTestDatabase, type TestDatabase } from './testing';

let t: TestDatabase;

beforeAll(async () => {
  t = await createTestDatabase();
});
afterAll(() => t.close());
beforeEach(() => t.reset());

const concert = {
  id: 'c1',
  slug: '2026-12-04-fun-club',
  date: '2026-12-04',
  venue_id: 'v1',
  name: { es: 'A-49 en Fun Club', en: 'A-49 at Fun Club' },
  lineup: ['A-49', 'Banda invitada'],
  status: 'published',
};
const member = {
  id: 'm1',
  slug: 'ana',
  name: 'Ana',
  role: { es: 'Voz' },
  sort_order: 1,
  status: 'published',
};

// Orden "equivocado" a propósito: la carga sigue el de las claves foráneas.
const seeds = {
  concerts: [concert],
  venues: { id: 'v1', name: 'Fun Club', city: 'Sevilla' },
  members: [member],
  sections: [
    {
      id: 'banda',
      sort_order: 1,
      title: { es: 'La banda' },
      paragraphs: [{ key: 'intro', text: { es: 'Somos A-49.' }, lead: true }],
      status: 'published',
    },
  ],
  settings: { modules: { news: { enabled: false } } },
  site: { name: 'A-49' },
};

describe('seedDatabase', () => {
  it('carga las semillas tal cual, en el orden de las claves foráneas', async () => {
    const report = await seedDatabase(t.db, seeds);
    expect(report).toEqual({
      loaded: { settings: 1, venues: 1, members: 1, concerts: 1, sections: 1 },
      skipped: ['site'],
    });
    const [row] = await t.db.select().from(concerts);
    expect(row).toMatchObject(concert);
    expect((await t.db.select().from(members))[0]).toMatchObject(member);
    expect((await t.db.select().from(settings))[0]?.modules).toEqual({ news: { enabled: false } });
  });

  it('se puede repetir: actualiza por id sin duplicar', async () => {
    await seedDatabase(t.db, seeds);
    await seedDatabase(t.db, { ...seeds, venues: { ...seeds.venues, city: 'Sevilla (centro)' } });
    const rows = await t.db.select().from(venues);
    expect(rows).toHaveLength(1);
    expect(rows[0]?.city).toBe('Sevilla (centro)');
    expect(await t.db.select().from(concerts)).toHaveLength(1);
  });

  it('una columna desconocida es un error y no se carga nada', async () => {
    const bad = { ...seeds, members: [{ ...member, instrumento: 'voz' }] };
    await expect(seedDatabase(t.db, bad)).rejects.toThrow(SeedError);
    await expect(seedDatabase(t.db, bad)).rejects.toThrow(/members\[0\]/);
    expect(await t.db.select().from(venues)).toHaveLength(0);
  });

  it('exige id en las filas (salvo settings) y objetos válidos', async () => {
    await expect(seedDatabase(t.db, { venues: { name: 'X', city: 'Y' } })).rejects.toThrow(/id/);
    await expect(seedDatabase(t.db, { venues: ['texto'] })).rejects.toThrow(SeedError);
    await expect(
      seedDatabase(t.db, { members: { id: 'm1', slug: 'a', name: 'A', role: 'Voz' } }),
    ).rejects.toThrow(/role/);
  });

  it('cubre todas las tablas de contenido', () => {
    expect(SEED_TABLES.map(([name]) => name)).toEqual([
      'settings',
      'media',
      'venues',
      'members',
      'galleries',
      'gallery_items',
      'concerts',
      'posts',
      'press',
      'sections',
      'epk_assets',
    ]);
  });
});

describe('loadSeedFiles', () => {
  it('lee un JSON por tabla y no falla si la carpeta no existe', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'a49-seeds-'));
    try {
      await writeFile(join(dir, 'venues.json'), JSON.stringify([seeds.venues]));
      await writeFile(join(dir, 'notas.txt'), 'no es una semilla');
      expect(await loadSeedFiles(dir)).toEqual({ venues: [seeds.venues] });
      expect(await loadSeedFiles(join(dir, 'no-existe'))).toEqual({});
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});
