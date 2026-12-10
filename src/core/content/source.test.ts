import { z } from 'astro/zod';
import { describe, expect, it, vi } from 'vitest';
import type { Database } from '../db/client';
import { DbSource } from '../repo/DbSource';
import { CachedSource } from './CachedSource';
import type { ContentSource } from './ContentService';
import { toContentRecord } from './record';
import { SeedSource } from './SeedSource';
import { MissingDatabaseSource, selectContentSource } from './source';

const noDb = () => {
  throw new Error('no debería conectarse');
};
const row = z.object({ id: z.string(), title: z.string() });

describe('selectContentSource', () => {
  it('con el backend apagado lee las semillas, aunque haya base de datos', () => {
    for (const databaseConfigured of [false, true]) {
      const source = selectContentSource({ backendEnabled: false, databaseConfigured, db: noDb });
      expect(source).toBeInstanceOf(SeedSource);
    }
  });

  it('con el backend encendido lee la base de datos (una instantánea por build)', async () => {
    const source = selectContentSource({
      backendEnabled: true,
      databaseConfigured: true,
      db: () => ({}) as Database,
    });
    expect(source).toBeInstanceOf(CachedSource);
    expect((source as unknown as { source: ContentSource }).source).toBeInstanceOf(DbSource);
  });

  it('con el backend encendido y sin DATABASE_URL falla, nunca vuelve a las semillas', async () => {
    const source = selectContentSource({
      backendEnabled: true,
      databaseConfigured: false,
      db: noDb,
    });
    expect(source).toBeInstanceOf(MissingDatabaseSource);
    await expect(source.list('concerts', row)).rejects.toThrow(/falta DATABASE_URL/);
    await expect(source.get('concerts', 'x', row)).rejects.toThrow(/falta DATABASE_URL/);
  });
});

describe('toContentRecord', () => {
  it('quita los nulos y las marcas de tiempo de la base de datos; deja el resto', () => {
    const doors = new Date('2026-12-04T19:30:00Z');
    expect(
      toContentRecord({
        id: 'a',
        starts_at: null,
        doors_at: doors,
        lineup: [],
        bio: { es: 'x' },
        created_at: new Date(),
        updated_at: new Date(),
      }),
    ).toEqual({ id: 'a', doors_at: doors, lineup: [], bio: { es: 'x' } });
  });

  it('lo que no es un registro se deja tal cual (lo rechaza el esquema)', () => {
    expect(toContentRecord(null)).toBeNull();
    expect(toContentRecord(['a'])).toEqual(['a']);
  });
});

describe('CachedSource', () => {
  function counting(items: unknown[]) {
    const list = vi.fn(async () => structuredClone(items));
    const source: ContentSource = { list: list as ContentSource['list'], get: vi.fn() };
    return { source, list };
  }

  it('lee cada colección una vez y da a cada uno su propia copia', async () => {
    const { source, list } = counting([
      { id: 'b', title: 'B' },
      { id: 'a', title: 'A' },
    ]);
    const cached = new CachedSource(source);
    const first = await cached.list('posts', row);
    first.sort((x, y) => x.id.localeCompare(y.id));
    const second = await cached.list('posts', row);
    expect(second.map((item) => item.id)).toEqual(['b', 'a']);
    expect(await cached.get('posts', 'a', row)).toEqual({ id: 'a', title: 'A' });
    expect(await cached.get('posts', 'z', row)).toBeNull();
    expect(list).toHaveBeenCalledTimes(1);
  });

  it('caduca a los ttlMs', async () => {
    const { source, list } = counting([]);
    let now = 0;
    const cached = new CachedSource(source, 1000, () => now);
    await cached.list('posts', row);
    now = 999;
    await cached.list('posts', row);
    now = 1000;
    await cached.list('posts', row);
    expect(list).toHaveBeenCalledTimes(2);
  });

  it('una lectura que falla no se guarda', async () => {
    const list = vi
      .fn()
      .mockRejectedValueOnce(new Error('Neon no responde'))
      .mockResolvedValueOnce([]);
    const cached = new CachedSource({ list, get: vi.fn() } as unknown as ContentSource);
    await expect(cached.list('posts', row)).rejects.toThrow('Neon no responde');
    await expect(cached.list('posts', row)).resolves.toEqual([]);
  });
});
