import { z } from 'astro/zod';
import type { InferInsertModel } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { concerts, members, sections, venues } from '../db/schema';
import { createTestDatabase, type TestDatabase } from '../db/testing';
import { EventBus } from '../events/bus';
import type { DomainEvents } from '../events/types';
import { BadRequestError } from '../http/errors';
import { BaseRepository } from './BaseRepository';
import { DbSource } from './DbSource';
import { mapDbError, pgErrorCode } from './dbErrors';

let t: TestDatabase;

beforeAll(async () => {
  t = await createTestDatabase();
});
afterAll(() => t.close());
beforeEach(() => t.reset());

const db = () => t.db;

function membersRepo() {
  const bus = new EventBus<DomainEvents>();
  const saved = vi.fn();
  const deleted = vi.fn();
  bus.on('content.saved', saved);
  bus.on('content.deleted', deleted);
  return { repo: new BaseRepository(members, db, { events: bus }), saved, deleted };
}

const ana = { slug: 'ana', name: 'Ana', role: { es: 'Voz', en: 'Vocals' } };

describe('BaseRepository (Repository + Template Method)', () => {
  it('crea validando con la base Zod, con valores por defecto, y emite content.saved', async () => {
    const { repo, saved } = membersRepo();
    const created = await repo.create(ana, { userId: 'u1' });
    expect(created).toMatchObject({ ...ana, status: 'draft', sort_order: 0, bio: null });
    expect(created.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(created.created_at).toBeInstanceOf(Date);
    expect(saved).toHaveBeenCalledWith({
      entity: 'members',
      id: created.id,
      operation: 'create',
      userId: 'u1',
    });
    expect(repo.entity).toBe('members');
    expect(repo.hasStatus).toBe(true);
  });

  it('rechaza datos que no cumplen el esquema (ZodError → 400 en el pipeline)', async () => {
    const { repo, saved } = membersRepo();
    await expect(repo.create({ slug: 'x' })).rejects.toBeInstanceOf(z.ZodError);
    await expect(repo.create({ ...ana, status: 'archivado' })).rejects.toBeInstanceOf(z.ZodError);
    // Campos { es, en }: el español es obligatorio y ningún idioma puede ir vacío.
    await expect(repo.create({ ...ana, role: 'Voz' })).rejects.toBeInstanceOf(z.ZodError);
    await expect(repo.create({ ...ana, role: { es: 'Voz', fr: 'Voix' } })).rejects.toBeInstanceOf(
      z.ZodError,
    );
    await expect(repo.create({ ...ana, role: { en: 'Vocals' } })).rejects.toBeInstanceOf(
      z.ZodError,
    );
    await expect(repo.create({ ...ana, bio: { es: 'x', en: ' ' } })).rejects.toBeInstanceOf(
      z.ZodError,
    );
    expect(saved).not.toHaveBeenCalled();
  });

  it('un slug repetido es un conflicto (409), no un 500', async () => {
    const { repo } = membersRepo();
    await repo.create(ana);
    await expect(repo.create({ ...ana, name: 'Otra Ana' })).rejects.toMatchObject({
      status: 409,
      code: 'conflict',
    });
  });

  it('modifica sin cambiar el id y emite content.saved (update)', async () => {
    const { repo, saved } = membersRepo();
    const created = await repo.create(ana);
    const updated = await repo.update(created.id, {
      name: 'Ana B.',
      id: 'otro',
      created_at: '2000-01-01T00:00:00Z',
      status: 'published',
    });
    expect(updated).toMatchObject({
      id: created.id,
      name: 'Ana B.',
      status: 'published',
      slug: 'ana',
    });
    expect(updated.updated_at.getTime()).toBeGreaterThanOrEqual(created.updated_at.getTime());
    expect(updated.created_at).toEqual(created.created_at);
    expect(saved).toHaveBeenLastCalledWith({
      entity: 'members',
      id: created.id,
      operation: 'update',
      userId: null,
    });
    await expect(repo.update('no-existe', { name: 'x' })).rejects.toMatchObject({ status: 404 });
  });

  it('borra y emite content.deleted; borrar lo que no existe da 404', async () => {
    const { repo, deleted } = membersRepo();
    const created = await repo.create(ana);
    await repo.delete(created.id, { userId: 'u2' });
    expect(await repo.get(created.id)).toBeNull();
    expect(deleted).toHaveBeenCalledWith({ entity: 'members', id: created.id, userId: 'u2' });
    await expect(repo.delete(created.id)).rejects.toMatchObject({ status: 404 });
  });

  it('distingue publicado y borrador, filtra, ordena y pagina', async () => {
    const { repo } = membersRepo();
    const a = await repo.create({ ...ana, sort_order: 2, status: 'published' });
    const b = await repo.create({ slug: 'bea', name: 'Bea', role: { es: 'Bajo' }, sort_order: 1 });
    const c = await repo.create({
      slug: 'carla',
      name: 'Carla',
      role: { es: 'Batería' },
      sort_order: 3,
      status: 'published',
    });

    expect((await repo.list()).map((row) => row.slug)).toEqual(['bea', 'ana', 'carla']);
    expect((await repo.list({ status: 'draft' })).map((row) => row.id)).toEqual([b.id]);
    expect((await repo.listPublished()).map((row) => row.id)).toEqual([a.id, c.id]);
    expect((await repo.list({ where: { slug: 'carla' } })).map((row) => row.id)).toEqual([c.id]);
    expect((await repo.list({ limit: 1, offset: 1 })).map((row) => row.id)).toEqual([a.id]);
    expect(await repo.getPublished(a.id)).toMatchObject({ id: a.id });
    expect(await repo.getPublished(b.id)).toBeNull();
    expect(await repo.get(b.id)).toMatchObject({ id: b.id });
    await expect(repo.list({ where: { nope: 1 } as never })).rejects.toThrow(/nope/);
  });

  it('en tablas sin estado, todo es público', async () => {
    const repo = new BaseRepository(venues, db);
    const venue = await repo.create({ name: 'Sala Fun Club', city: 'Sevilla' });
    expect(repo.hasStatus).toBe(false);
    expect(await repo.listPublished()).toHaveLength(1);
    expect(await repo.getPublished(venue.id)).toMatchObject({ name: 'Sala Fun Club' });
  });

  it('las claves foráneas dan 409: sala inexistente o sala con conciertos', async () => {
    const venuesRepo = new BaseRepository(venues, db);
    const concertsRepo = new BaseRepository(concerts, db);
    const concert = {
      slug: '2026-12-04-fun-club',
      date: '2026-12-04',
      name: { es: 'A-49 en Fun Club' },
      lineup: ['A-49'],
    };
    await expect(concertsRepo.create({ ...concert, venue_id: 'no-existe' })).rejects.toMatchObject({
      status: 409,
    });
    const venue = await venuesRepo.create({ name: 'Fun Club', city: 'Sevilla' });
    const created = await concertsRepo.create({ ...concert, venue_id: venue.id });
    expect(created).toMatchObject({
      date: '2026-12-04',
      event_status: 'scheduled',
      lineup: ['A-49'],
    });
    await expect(venuesRepo.delete(venue.id)).rejects.toMatchObject({ status: 409 });
  });

  it('los módulos concretan los pasos con los ganchos y sus propios esquemas', async () => {
    type Insert = InferInsertModel<typeof members>;
    class MembersRepository extends BaseRepository<typeof members> {
      protected override async beforeCreate(data: Insert): Promise<Insert> {
        return { ...data, slug: data.slug.trim().toLowerCase() };
      }
      protected override async beforeDelete(): Promise<void> {
        throw new BadRequestError('member_in_use');
      }
    }
    const strictName = z.object({
      slug: z.string(),
      name: z.string().min(2),
      role: z.object({ es: z.string() }),
    });
    const repo = new MembersRepository(members, db, { schemas: { insert: strictName } });
    const created = await repo.create({ slug: '  ANA ', name: 'Ana', role: { es: 'Voz' } });
    expect(created.slug).toBe('ana');
    await expect(repo.create({ slug: 'b', name: 'B', role: { es: 'x' } })).rejects.toBeInstanceOf(
      z.ZodError,
    );
    await expect(repo.delete(created.id)).rejects.toMatchObject({ code: 'member_in_use' });
  });
});

describe('errores de la base de datos', () => {
  it('encuentra el código SQLSTATE también envuelto en cause', () => {
    const pg = Object.assign(new Error('duplicate key'), { code: '23505' });
    expect(pgErrorCode(new Error('Failed query', { cause: pg }))).toBe('23505');
    expect(pgErrorCode(new Error('x'))).toBeUndefined();
  });

  it('traduce las restricciones a errores genéricos y deja pasar el resto', () => {
    const withCode = (code: string) => Object.assign(new Error(), { code });
    expect(mapDbError(withCode('23505'))).toMatchObject({ status: 409 });
    expect(mapDbError(withCode('23503'))).toMatchObject({ status: 409 });
    expect(mapDbError(withCode('23001'))).toMatchObject({ status: 409 });
    expect(mapDbError(withCode('23514'))).toMatchObject({ status: 400 });
    expect(mapDbError(withCode('22P02'))).toMatchObject({ status: 400 });
    const other = withCode('08006');
    expect(mapDbError(other)).toBe(other);
  });
});

describe('DbSource (ContentSource sobre la base de datos)', () => {
  const memberSchema = z.object({ id: z.string(), slug: z.string(), name: z.string() });

  it('solo devuelve lo publicado, validado con el esquema del módulo', async () => {
    await t.db.insert(members).values([
      { id: 'm1', slug: 'ana', name: 'Ana', role: { es: 'Voz' }, status: 'published' },
      { id: 'm2', slug: 'bea', name: 'Bea', role: { es: 'Bajo' } },
    ]);
    const source = new DbSource(db);
    expect(await source.list('members', memberSchema)).toEqual([
      { id: 'm1', slug: 'ana', name: 'Ana' },
    ]);
    expect(await source.get('members', 'm1', memberSchema)).toEqual({
      id: 'm1',
      slug: 'ana',
      name: 'Ana',
    });
    expect(await source.get('members', 'm2', memberSchema)).toBeNull();
    expect(await source.get('members', 'm9', memberSchema)).toBeNull();
  });

  it('un registro que no cumple el esquema es un error del build, no se oculta', async () => {
    await t.db
      .insert(members)
      .values({ id: 'm1', slug: 'ana', name: 'Ana', role: { es: 'Voz' }, status: 'published' });
    const source = new DbSource(db);
    await expect(
      source.list('members', z.object({ name: z.string().min(10) })),
    ).rejects.toBeInstanceOf(z.ZodError);
  });

  it('sirve los textos de sección en orden, con sus párrafos', async () => {
    await t.db.insert(sections).values([
      {
        id: 'seis',
        sort_order: 2,
        title: { es: 'Seis' },
        paragraphs: [{ text: { es: 'B' } }],
        status: 'published',
      },
      {
        id: 'banda',
        sort_order: 1,
        title: { es: 'La banda', en: 'The band' },
        paragraphs: [{ key: 'intro', text: { es: 'A' }, lead: true }],
        status: 'published',
      },
      { id: 'borrador', title: { es: 'X' }, sort_order: 0 },
    ]);
    const schema = z.object({
      id: z.string(),
      title: z.object({ es: z.string(), en: z.string().optional() }),
      paragraphs: z.array(z.object({ text: z.object({ es: z.string() }) }).loose()),
    });
    const rows = await new DbSource(db).list('sections', schema);
    expect(rows.map((row) => row.id)).toEqual(['banda', 'seis']);
    expect(rows[0]?.paragraphs).toEqual([{ key: 'intro', text: { es: 'A' }, lead: true }]);
  });

  it('las colecciones son las tablas; una desconocida es un error', async () => {
    const source = new DbSource(db);
    await t.db.insert(venues).values({ id: 'v1', name: 'Fun Club', city: 'Sevilla' });
    expect(await source.list('venues', z.object({ city: z.string() }))).toEqual([
      { city: 'Sevilla' },
    ]);
    await expect(source.list('usuarios', z.unknown())).rejects.toThrow(/usuarios/);
  });
});
