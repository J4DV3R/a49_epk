import { describe, expect, it } from 'vitest';
import { z } from 'astro/zod';
import { ModuleRegistry, type Audience, type ModuleDefinition } from './modules';
import type { Repository } from './repo/Repository';

type Item = { id: string; title: string };

const emptyRepository: Repository<Item> = {
  list: async () => [],
  get: async () => null,
  create: async (data) => data,
  update: async (id, data) => ({ id, title: '', ...data }),
  delete: async () => undefined,
};

function moduleDef(
  key: string,
  order: number,
  { audience = 'public', visible = true }: { audience?: Audience; visible?: boolean } = {},
): ModuleDefinition<Item> {
  return {
    key,
    audience,
    order,
    schema: z.object({ id: z.string(), title: z.string() }),
    repository: emptyRepository,
    isVisible: async () => visible,
  };
}

const keys = (modules: { key: string }[]) => modules.map((m) => m.key);
const ctx = { locale: 'es' } as const;

describe('ModuleRegistry', () => {
  it('registra módulos y los recupera por clave', () => {
    const concerts = moduleDef('concerts', 1);
    const registry = new ModuleRegistry().register(concerts);

    expect(registry.get('concerts')).toBe(concerts);
    expect(registry.get('news')).toBeUndefined();
  });

  it('rechaza claves duplicadas', () => {
    const registry = new ModuleRegistry([moduleDef('concerts', 1)]);

    expect(() => registry.register(moduleDef('concerts', 2))).toThrow(/duplicado/);
  });

  it('lista por orden y, a igual orden, por clave', () => {
    const registry = new ModuleRegistry([
      moduleDef('press', 3),
      moduleDef('news', 1),
      moduleDef('concerts', 1),
      moduleDef('members', 2),
    ]);

    expect(keys(registry.list())).toEqual(['concerts', 'news', 'members', 'press']);
  });

  it('filtra la lista por público', () => {
    const registry = new ModuleRegistry([
      moduleDef('setlists', 1, { audience: 'admin' }),
      moduleDef('concerts', 2),
    ]);

    expect(keys(registry.list('public'))).toEqual(['concerts']);
    expect(keys(registry.list('admin'))).toEqual(['setlists']);
    expect(keys(registry.list())).toEqual(['setlists', 'concerts']);
  });

  it('visible() devuelve solo los módulos públicos con isVisible, en orden', async () => {
    const registry = new ModuleRegistry([
      moduleDef('news', 2, { visible: false }),
      moduleDef('press', 3),
      moduleDef('setlists', 0, { audience: 'admin' }),
      moduleDef('concerts', 1),
    ]);

    expect(keys(await registry.visible(ctx))).toEqual(['concerts', 'press']);
  });

  it('pasa el contexto a isVisible', async () => {
    const seen: string[] = [];
    const registry = new ModuleRegistry([
      {
        ...moduleDef('news', 1),
        isVisible: async ({ locale }) => {
          seen.push(locale);
          return locale === 'es';
        },
      },
    ]);

    expect(keys(await registry.visible({ locale: 'en' }))).toEqual([]);
    expect(keys(await registry.visible({ locale: 'es' }))).toEqual(['news']);
    expect(seen).toEqual(['en', 'es']);
  });
});
