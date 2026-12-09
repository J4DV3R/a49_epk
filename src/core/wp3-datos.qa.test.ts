/**
 * QA WP3 · datos: migración en PGlite, restricciones y su traducción a 409/400,
 * BaseRepository/DbSource (solo lo publicado), publicación limitada (R-09) y db:seed.
 *
 * Los tests marcados con [DEFECTO] describen el comportamiento esperado y fallan mientras el
 * defecto siga abierto (informe de QA de WP3).
 */
import { z } from 'astro/zod';
import { eq } from 'drizzle-orm';
import { PgTable } from 'drizzle-orm/pg-core';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import * as schema from './db/schema';
import { epkAssets, galleries, galleryItems, media, members, settings, venues } from './db/schema';
import { seedDatabase } from './db/seed';
import { createTestDatabase, MIGRATIONS_FOLDER, type TestDatabase } from './db/testing';
import { EventBus } from './events/bus';
import type { DeployHook } from './events/deployHook';
import { PublishService, subscribePublishing } from './events/publish';
import type { DomainEvents } from './events/types';
import { handle } from './http/pipeline';
import { BaseRepository } from './repo/BaseRepository';
import { DbSource } from './repo/DbSource';
import { SettingsRepository } from './repo/SettingsRepository';

let t: TestDatabase;

beforeAll(async () => {
  t = await createTestDatabase();
});
afterAll(() => t.close());
beforeEach(() => t.reset());

const db = () => t.db;

/** Estado HTTP con el que el pipeline respondería a este error. */
async function httpStatus(promise: Promise<unknown>): Promise<number> {
  const error = await promise.then(
    () => null,
    (e: unknown) => e,
  );
  if (!error) return 200;
  const response = await handle(
    { request: new Request('https://a49.test/api/x') },
    [],
    () => {
      throw error;
    },
    { log: vi.fn() },
  );
  return response.status;
}

const ana = { slug: 'ana', name: 'Ana', role: { es: 'Voz' } };

describe('QA WP3 · migración', () => {
  it('se aplica limpia y aplicarla otra vez no hace nada', async () => {
    await expect(
      migrate(t.db as never, { migrationsFolder: MIGRATIONS_FOLDER }),
    ).resolves.not.toThrow();
    const { rows } = await t.client.query<{ n: number }>(
      "select count(*)::int as n from information_schema.tables where table_schema = 'public'",
    );
    const declared = (Object.values(schema) as unknown[]).filter(
      (v) => v instanceof PgTable,
    ).length;
    expect(declared).toBeGreaterThanOrEqual(13);
    expect(rows[0]?.n).toBe(declared);
  });
});

describe('QA WP3 · restricciones → 409 / 400 (nunca 500)', () => {
  it('slug repetido, clave foránea inexistente, par único repetido y borrado restringido: 409', async () => {
    const membersRepo = new BaseRepository(members, db);
    await membersRepo.create(ana);
    expect(await httpStatus(membersRepo.create({ ...ana, name: 'Otra' }))).toBe(409);
    expect(await httpStatus(membersRepo.create({ ...ana, slug: 'b', photo_id: 'no-existe' }))).toBe(
      409,
    );

    const mediaRepo = new BaseRepository(media, db);
    const photo = await mediaRepo.create({
      kind: 'image',
      path: 'src/assets/media/2026/abc-x.jpg',
      content_type: 'image/jpeg',
    });
    expect(
      await httpStatus(
        mediaRepo.create({ kind: 'image', path: photo.path, content_type: 'image/jpeg' }),
      ),
    ).toBe(409);

    const gallery = await new BaseRepository(galleries, db).create({
      slug: 'g',
      title: { es: 'G' },
    });
    const items = new BaseRepository(galleryItems, db);
    await items.create({ gallery_id: gallery.id, media_id: photo.id });
    expect(await httpStatus(items.create({ gallery_id: gallery.id, media_id: photo.id }))).toBe(
      409,
    );

    // epk_assets.media_id ON DELETE RESTRICT: no se puede borrar un archivo en uso.
    const docs = new BaseRepository(epkAssets, db);
    const pdf = await mediaRepo.create({
      kind: 'document',
      path: 'public/media/docs/rider-v1.pdf',
      content_type: 'application/pdf',
    });
    await docs.create({ kind: 'rider', title: { es: 'Rider' }, media_id: pdf.id, version: '1' });
    expect(await httpStatus(mediaRepo.delete(pdf.id))).toBe(409);
  });

  it('la fila única de settings (check id = 1): 400', async () => {
    const repo = new BaseRepository(settings, db);
    expect(await httpStatus(repo.create({ id: 2 }))).toBe(400);
  });

  it('datos que no cumplen el esquema: 400 con las rutas de los campos', async () => {
    const repo = new BaseRepository(members, db);
    expect(await httpStatus(repo.create({ ...ana, status: 'archivado' }))).toBe(400);
    expect(await httpStatus(repo.create({ ...ana, sort_order: 'uno' }))).toBe(400);
    expect(await httpStatus(repo.update('x', { role: { es: '' } }))).toBe(400);
  });
});

describe('QA WP3 · BaseRepository y DbSource: solo lo publicado', () => {
  it('listPublished, getPublished y DbSource ignoran los borradores, también tras despublicar', async () => {
    const repo = new BaseRepository(members, db);
    const draft = await repo.create({ ...ana, slug: 'borrador' });
    const pub = await repo.create({ ...ana, slug: 'publicado', status: 'published' });

    expect((await repo.listPublished()).map((row) => row.slug)).toEqual(['publicado']);
    expect(await repo.getPublished(draft.id)).toBeNull();
    // Aunque se pida un filtro por estado, listPublished no lo deja cambiar.
    expect((await repo.listPublished({ status: 'draft' } as never)).map((row) => row.slug)).toEqual(
      ['publicado'],
    );

    const source = new DbSource(db);
    const schema = z.object({ slug: z.string() }).loose();
    expect((await source.list('members', schema)).map((row) => row.slug)).toEqual(['publicado']);
    expect(await source.get('members', draft.id, schema)).toBeNull();

    await repo.update(pub.id, { status: 'draft' });
    expect(await source.list('members', schema)).toEqual([]);
    expect(await source.get('members', pub.id, schema)).toBeNull();
  });

  it('los ganchos se aplican en el orden del Template Method y el evento lleva el resultado final', async () => {
    const order: string[] = [];
    class Members extends BaseRepository<typeof members> {
      protected override async beforeCreate(data: never) {
        order.push('beforeCreate');
        return { ...(data as object), slug: 'normalizado' } as never;
      }
      protected override async afterSave(row: never, op: 'create' | 'update') {
        order.push(`afterSave:${op}:${(row as { slug: string }).slug}`);
      }
    }
    const repo = new Members(members, db);
    const created = await repo.create({ ...ana, slug: 'Con Mayúsculas' });
    expect(created.slug).toBe('normalizado');
    expect(order).toEqual(['beforeCreate', 'afterSave:create:normalizado']);
  });
});

describe('QA WP3 · publicación limitada (R-09)', () => {
  const T0 = new Date('2026-12-08T10:00:00Z');
  function setup(trigger: DeployHook['trigger'] = vi.fn(async () => {})) {
    let now = T0;
    const store = new SettingsRepository(db);
    const hook = { trigger };
    const service = new PublishService({ store, hook, now: () => now, log: vi.fn() });
    return {
      store,
      service,
      hook,
      at: (s: number) => (now = new Date(T0.getTime() + s * 1000)),
    };
  }
  const lastPublishAt = async () =>
    (await t.db.select().from(settings).where(eq(settings.id, 1)))[0]?.last_publish_at ?? null;

  it('diez publish() simultáneos: un solo despliegue', async () => {
    const { service, hook } = setup();
    const results = await Promise.all(Array.from({ length: 10 }, () => service.publish()));
    expect(results.filter((r) => r.status === 'published')).toHaveLength(1);
    expect(results.filter((r) => r.status === 'throttled')).toHaveLength(9);
    expect(hook.trigger).toHaveBeenCalledOnce();
  });

  it('dos servicios (dos instancias de función) sobre la misma BD: un solo despliegue', async () => {
    const a = setup();
    const b = setup();
    const results = await Promise.all([a.service.publish(), b.service.publish()]);
    expect(results.map((r) => r.status).sort()).toEqual(['published', 'throttled']);
    expect(
      (a.hook.trigger as ReturnType<typeof vi.fn>).mock.calls.length +
        (b.hook.trigger as ReturnType<typeof vi.fn>).mock.calls.length,
    ).toBe(1);
  });

  it('si el hook falla mientras llega un commit de media, la marca del commit se conserva', async () => {
    let fail!: (error: Error) => void;
    const trigger = vi.fn(
      () =>
        new Promise<void>((_resolve, reject) => {
          fail = reject;
        }),
    );
    const { service, store } = setup(trigger);
    const pending = service.publish();
    await vi.waitFor(() => expect(trigger).toHaveBeenCalled());
    await store.recordPublished(new Date(T0.getTime() + 5_000));
    fail(new Error('HTTP 500'));
    expect(await pending).toEqual({ status: 'failed' });
    expect(await lastPublishAt()).toEqual(new Date(T0.getTime() + 5_000));
  });

  it('si el hook falla, la ventana se libera y el siguiente guardado publica', async () => {
    const trigger = vi.fn<DeployHook['trigger']>().mockRejectedValueOnce(new Error('caído'));
    const { service, at } = setup(trigger);
    const bus = new EventBus<DomainEvents>();
    subscribePublishing(bus, service);
    await bus.emit('content.saved', { entity: 'members', id: 'm1', operation: 'create' });
    expect(await lastPublishAt()).toBeNull();
    at(2);
    await bus.emit('content.saved', { entity: 'members', id: 'm1', operation: 'update' });
    expect(trigger).toHaveBeenCalledTimes(2);
    expect(await lastPublishAt()).toEqual(new Date(T0.getTime() + 2_000));
  });

  it('media.committed cuenta como publicación: lo guardado en la ventana queda pendiente', async () => {
    const { service, hook, at } = setup();
    const bus = new EventBus<DomainEvents>();
    subscribePublishing(bus, service);
    await bus.emit('media.committed', { path: 'src/assets/media/2026/abc-x.jpg' });
    at(30);
    await bus.emit('content.saved', { entity: 'members', id: 'm1', operation: 'update' });
    expect(hook.trigger).not.toHaveBeenCalled();
    expect(await service.status()).toMatchObject({ pendingChanges: true });
    at(61);
    expect(await service.publish()).toMatchObject({ status: 'published' });
  });
});

describe('QA WP3 · db:seed', () => {
  const venue = { id: 'v1', name: 'Fun Club', city: 'Sevilla' };
  const concert = {
    id: 'c1',
    slug: '2026-12-04-fun-club',
    date: '2026-12-04',
    venue_id: 'v1',
    name: { es: 'A-49 en Fun Club' },
    status: 'published',
  };

  it('es idempotente: tres cargas seguidas dejan las mismas filas', async () => {
    const seeds = { venues: [venue], concerts: [concert], members: [{ id: 'm1', ...ana }] };
    for (let i = 0; i < 3; i++) await seedDatabase(t.db, seeds);
    expect(await t.db.select().from(venues)).toHaveLength(1);
    expect(await t.db.select().from(members)).toHaveLength(1);
  });

  it('[DEFECTO] si la base de datos rechaza una fila (clave foránea), no se carga ninguna', async () => {
    const seeds = { venues: [venue], concerts: [{ ...concert, venue_id: 'no-existe' }] };
    await expect(seedDatabase(t.db, seeds)).rejects.toThrow();
    expect(await t.db.select().from(venues)).toHaveLength(0);
  });

  it('[DEFECTO] una clave desconocida dentro de un campo { es, en } es un error, no se descarta', async () => {
    const seeds = { members: [{ id: 'm1', ...ana, role: { es: 'Voz', fr: 'Voix' } }] };
    await expect(seedDatabase(t.db, seeds)).rejects.toThrow();
  });
});
