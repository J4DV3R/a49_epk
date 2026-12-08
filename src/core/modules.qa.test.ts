// Casos límite del registro de módulos añadidos por QA (WP0). Los marcados como
// «defecto» fallan con la implementación actual y documentan el comportamiento esperado.
import { describe, expect, it, vi } from 'vitest';
import { z } from 'astro/zod';
import { ModuleRegistry, type AnyModule, type Audience, type ModuleDefinition } from './modules';
import type { Repository } from './repo/Repository';

type Item = { id: string };

const repository: Repository<Item> = {
  list: async () => [],
  get: async () => null,
  create: async (data) => data,
  update: async (id) => ({ id }),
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
    schema: z.object({ id: z.string() }),
    repository,
    isVisible: async () => visible,
  };
}

const keys = (modules: { key: string }[]) => modules.map((m) => m.key);
const ctx = { locale: 'es' } as const;

function permutations<T>(items: T[]): T[][] {
  if (items.length <= 1) return [items];
  return items.flatMap((item, i) =>
    permutations([...items.slice(0, i), ...items.slice(i + 1)]).map((rest) => [item, ...rest]),
  );
}

describe('ModuleRegistry · orden estable', () => {
  it('el orden no depende del orden de registro', () => {
    const defs = [
      moduleDef('press', 2),
      moduleDef('news', 1),
      moduleDef('concerts', 1),
      moduleDef('members', 0),
    ];
    const expected = ['members', 'concerts', 'news', 'press'];
    for (const perm of permutations(defs)) {
      expect(keys(new ModuleRegistry(perm).list())).toEqual(expected);
    }
  });

  it('la lista devuelta es una copia: mutarla no altera el registro', () => {
    const registry = new ModuleRegistry([moduleDef('news', 1), moduleDef('press', 2)]);
    registry.list().reverse().pop();
    expect(keys(registry.list())).toEqual(['news', 'press']);
  });

  it('un `order` no finito (NaN) se rechaza o no rompe la determinación del orden', () => {
    const defs = [moduleDef('b', 2), moduleDef('x', Number.NaN), moduleDef('a', 1)];
    const results = new Set(
      permutations(defs).map((perm) => {
        try {
          return keys(new ModuleRegistry(perm).list()).join(',');
        } catch {
          return 'rechazado';
        }
      }),
    );
    // Esperado: siempre rechazado, o siempre el mismo orden.
    expect(results.size).toBe(1);
  });
});

describe('ModuleRegistry · claves', () => {
  it('rechaza una clave duplicada aunque cambie el resto de la definición', () => {
    const registry = new ModuleRegistry([moduleDef('concerts', 1, { audience: 'admin' })]);
    expect(() => registry.register(moduleDef('concerts', 9))).toThrow(/duplicado/);
    expect(registry.get('concerts')?.audience).toBe('admin');
  });

  it('el constructor también rechaza duplicados', () => {
    expect(() => new ModuleRegistry([moduleDef('news', 1), moduleDef('news', 2)])).toThrow(
      /duplicado/,
    );
  });

  it('defecto: claves que solo difieren en mayúsculas se consideran duplicadas', () => {
    // La clave se usará en rutas como /api/admin/[module] y en `settings`.
    const registry = new ModuleRegistry([moduleDef('concerts', 1)]);
    expect(() => registry.register(moduleDef('Concerts', 2))).toThrow();
  });

  it('defecto: rechaza claves vacías o que no sirven como segmento de URL', () => {
    for (const key of ['', ' ', 'a/b', 'con espacio']) {
      expect(() => new ModuleRegistry([moduleDef(key, 1)]), JSON.stringify(key)).toThrow();
    }
  });
});

describe('ModuleRegistry · módulos `admin` nunca en la web pública', () => {
  it('un módulo admin visible no aparece en visible() ni en list("public")', async () => {
    const registry = new ModuleRegistry([
      moduleDef('setlists', 0, { audience: 'admin', visible: true }),
      moduleDef('rehearsals', 5, { audience: 'admin', visible: true }),
    ]);
    expect(await registry.visible(ctx)).toEqual([]);
    expect(await registry.visible({ locale: 'en' })).toEqual([]);
    expect(registry.list('public')).toEqual([]);
  });

  it('ni siquiera se evalúa isVisible() de un módulo admin', async () => {
    const isVisible = vi.fn(async () => true);
    const admin: AnyModule = { ...moduleDef('setlists', 0, { audience: 'admin' }), isVisible };
    await new ModuleRegistry([admin, moduleDef('news', 1)]).visible(ctx);
    expect(isVisible).not.toHaveBeenCalled();
  });

  it('un audience desconocido (datos mal tipados) no se trata como público', async () => {
    const rogue = { ...moduleDef('rogue', 1), audience: 'Public' } as unknown as AnyModule;
    const registry = new ModuleRegistry([rogue]);
    expect(await registry.visible(ctx)).toEqual([]);
  });
});

describe('ModuleRegistry · visible()', () => {
  it('evalúa isVisible una sola vez por módulo y conserva el orden', async () => {
    const calls: string[] = [];
    const def = (key: string, order: number, visible: boolean): AnyModule => ({
      ...moduleDef(key, order),
      isVisible: async () => {
        calls.push(key);
        // Resolución en distinto orden que el de registro.
        await new Promise((r) => setTimeout(r, visible ? 5 : 1));
        return visible;
      },
    });
    const registry = new ModuleRegistry([
      def('press', 3, true),
      def('news', 2, false),
      def('concerts', 1, true),
    ]);
    expect(keys(await registry.visible(ctx))).toEqual(['concerts', 'press']);
    expect(calls.sort()).toEqual(['concerts', 'news', 'press']);
  });

  it('un registro vacío no muestra nada', async () => {
    expect(await new ModuleRegistry().visible(ctx)).toEqual([]);
  });
});
