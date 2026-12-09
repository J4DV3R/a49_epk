import { describe, expect, it } from 'vitest';
import { z } from 'astro/zod';
import type { Repository } from '@core/repo/Repository';
import {
  discoverModules,
  ModuleRegistry,
  resolveSettings,
  type Audience,
  type ModuleDefinition,
  type ModuleExports,
  type ModuleSettingsSource,
} from './modules';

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

describe('ModuleRegistry · claves y orden válidos', () => {
  it.each(['concerts', 'news', 'epk', 'press-kit', 'a1'])('acepta la clave %j', (key) => {
    expect(() => new ModuleRegistry([moduleDef(key, 1)])).not.toThrow();
  });

  it.each(['', ' ', 'con espacio', 'a/b', 'Concerts', 'CONCERTS', '1news', '-news', 'news_'])(
    'rechaza la clave %j',
    (key) => {
      expect(() => new ModuleRegistry([moduleDef(key, 1)])).toThrow(/no válida/);
    },
  );

  it('rechaza un orden que no es un número finito', () => {
    for (const order of [Number.NaN, Infinity, -Infinity]) {
      expect(() => new ModuleRegistry([moduleDef('news', order)])).toThrow(/finito/);
    }
  });
});

describe('ModuleRegistry · activación y orden desde settings', () => {
  type Saved = Awaited<ReturnType<ModuleSettingsSource['load']>>;
  const source = (saved: Saved): ModuleSettingsSource => ({ load: async () => saved });
  const defs = () => [moduleDef('concerts', 1), moduleDef('news', 2), moduleDef('press', 3)];

  it('sin preferencias guardadas: todo activo y en el orden del código', async () => {
    const registry = new ModuleRegistry(defs());
    expect(keys(await registry.arranged())).toEqual(['concerts', 'news', 'press']);
    expect(keys(await registry.visible(ctx))).toEqual(['concerts', 'news', 'press']);
  });

  it('el orden guardado tiene prioridad sobre el del código', async () => {
    const registry = new ModuleRegistry(defs(), {
      settings: source({ press: { order: 0 }, concerts: { order: 5 } }),
    });
    expect(keys(await registry.visible(ctx))).toEqual(['press', 'news', 'concerts']);
    expect(keys(registry.list())).toEqual(['concerts', 'news', 'press']);
  });

  it('un módulo desactivado no aparece aunque tenga contenido', async () => {
    const registry = new ModuleRegistry(defs(), { settings: source({ news: { enabled: false } }) });
    expect(keys(await registry.arranged())).toEqual(['concerts', 'press']);
    expect(keys(await registry.visible(ctx))).toEqual(['concerts', 'press']);
  });

  it('ignora preferencias no válidas', () => {
    const news = moduleDef('news', 2);
    const invalid = { enabled: 'no', order: '1' } as unknown as Saved[string];
    expect(resolveSettings(news, { order: Number.NaN })).toEqual({ enabled: true, order: 2 });
    expect(resolveSettings(news, invalid)).toEqual({ enabled: true, order: 2 });
    expect(resolveSettings(news)).toEqual({ enabled: true, order: 2 });
  });
});

describe('discoverModules()', () => {
  it('registra un módulo con solo crear su carpeta', async () => {
    const found = import.meta.glob<ModuleExports>('./__fixtures__/modules/*/index.ts', {
      eager: true,
    });
    const registry = new ModuleRegistry(discoverModules(found));
    expect(keys(registry.list())).toEqual(['demo']);
    expect(keys(await registry.visible(ctx))).toEqual(['demo']);
  });

  it('exige que el index.ts exporte por defecto la definición', () => {
    expect(() => discoverModules({ './news/index.ts': {} })).toThrow(/exportar por defecto/);
    expect(() => discoverModules({ './news/index.ts': { default: 'news' } })).toThrow(
      /exportar por defecto/,
    );
  });

  it('exige que la carpeta se llame como la clave', () => {
    const found = { './noticias/index.ts': { default: moduleDef('news', 1) } };
    expect(() => discoverModules(found)).toThrow(/no coincide con su carpeta/);
  });
});
