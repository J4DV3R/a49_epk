import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { UPLOAD_CHUNK_BYTES, type MemoryStorage } from '@core/adapters/storage';
import { acceptInviteFlow, callRoute, uninstallPanelRuntime } from '@core/auth/testing';
import { installPanelRuntime } from '@core/auth/testing';
import type { Database } from '@core/db/client';
import { auditLog, galleries, sections, uploads } from '@core/db/schema';
import { createTestDatabase, type TestDatabase } from '@core/db/testing';
import { bootstrapAdmin } from '../../../scripts/admin-bootstrap';

import * as galleryItemIdRoute from '../../pages/api/admin/gallery-items/[id]';
import * as galleryItemsRoute from '../../pages/api/admin/gallery-items/index';
import * as galleryOrderRoute from '../../pages/api/admin/gallery-items/order';
import * as mediaIdRoute from '../../pages/api/admin/media/[id]';
import * as mediaFileRoute from '../../pages/api/admin/media/[id]/file';
import * as mediaReplaceRoute from '../../pages/api/admin/media/[id]/replace';
import * as mediaRoute from '../../pages/api/admin/media/index';
import * as mediaUsagesRoute from '../../pages/api/admin/media/usages';
import * as sectionIdRoute from '../../pages/api/admin/sections/[id]';
import * as sectionsRoute from '../../pages/api/admin/sections/index';
import * as chunkRoute from '../../pages/api/admin/uploads/[id]/[index]';
import * as completeRoute from '../../pages/api/admin/uploads/[id]/complete';
import * as uploadsRoute from '../../pages/api/admin/uploads/index';

let t: TestDatabase;
let storage: MemoryStorage;

vi.mock('@core/db', () => ({
  isDatabaseConfigured: () => true,
  getDb: (): Database => t.db,
}));

beforeAll(async () => {
  t = await createTestDatabase();
});
afterAll(() => {
  uninstallPanelRuntime();
  return t.close();
});
beforeEach(async () => {
  await t.reset();
  ({ storage } = installPanelRuntime(() => t.db));
});

const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0];
const pdf = (size = 64) => {
  const data = new Uint8Array(size);
  data.set([...'%PDF-1.7\n'].map((c) => c.charCodeAt(0)));
  return data;
};

type Session = Awaited<ReturnType<typeof acceptInviteFlow>>;
type MediaRow = { id: string; path: string; kind: string; alt: { es: string } | null };

async function admin(): Promise<Session> {
  const boot = await bootstrapAdmin(t.db, { email: 'admin@a49.test', name: 'Ana' });
  return acceptInviteFlow(boot.token, 'clave-admin-sevilla-2026', boot.email);
}

function send(session: Session) {
  return { cookie: session.cookie, csrfToken: session.csrf_token };
}

async function uploadImage(session: Session, name: string): Promise<MediaRow> {
  const fd = new FormData();
  fd.set('kind', 'image');
  fd.set('file', new File([new Uint8Array(PNG)], `${name}.png`, { type: 'image/png' }));
  fd.set('width', '800');
  fd.set('height', '600');
  fd.set('alt_es', `Foto ${name}`);
  const res = await callRoute(mediaRoute.POST, '/api/admin/media', {
    method: 'POST',
    formData: fd,
    ...send(session),
  });
  expect(res.status).toBe(201);
  return ((await res.json()) as { item: MediaRow }).item;
}

async function uploadRider(session: Session, version: string): Promise<MediaRow> {
  const fd = new FormData();
  fd.set('kind', 'document');
  fd.set('name', 'Rider técnico');
  fd.set('version', version);
  fd.set('file', new File([pdf()], 'rider.pdf', { type: 'application/pdf' }));
  const res = await callRoute(mediaRoute.POST, '/api/admin/media', {
    method: 'POST',
    formData: fd,
    ...send(session),
  });
  expect(res.status).toBe(201);
  return ((await res.json()) as { item: MediaRow }).item;
}

async function usages(session: Session) {
  const res = await callRoute(mediaUsagesRoute.GET, '/api/admin/media/usages', send(session));
  expect(res.status).toBe(200);
  return ((await res.json()) as { usages: Record<string, { entity: string; id: string }[]> })
    .usages;
}

describe('CU-15 · fotos de una galería desde el panel', () => {
  it('añade, pone pie, reordena y quita fotos; la foto sigue en la biblioteca', async () => {
    const session = await admin();
    await t.db
      .insert(galleries)
      .values({ id: 'fun-club', slug: 'fun-club', title: { es: 'Fun Club' }, status: 'published' });
    const a = await uploadImage(session, 'a');
    const b = await uploadImage(session, 'b');

    const add = async (mediaId: string) =>
      callRoute(galleryItemsRoute.POST, '/api/admin/gallery-items', {
        method: 'POST',
        body: { gallery_id: 'fun-club', media_id: mediaId },
        ...send(session),
      });
    const first = (await (await add(a.id)).json()) as { item: { id: string; position: number } };
    const second = (await (await add(b.id)).json()) as { item: { id: string; position: number } };
    expect([first.item.position, second.item.position]).toEqual([0, 1]);
    // La misma foto dos veces en la galería, no.
    expect((await add(a.id)).status).toBe(409);

    const caption = await callRoute(
      galleryItemIdRoute.PATCH,
      `/api/admin/gallery-items/${second.item.id}`,
      {
        method: 'PATCH',
        params: { id: second.item.id },
        body: { caption: { es: 'Fin del concierto' } },
        ...send(session),
      },
    );
    expect(caption.status).toBe(200);

    const reorder = await callRoute(galleryOrderRoute.POST, '/api/admin/gallery-items/order', {
      method: 'POST',
      body: { gallery_id: 'fun-club', ids: [second.item.id, first.item.id] },
      ...send(session),
    });
    expect(reorder.status).toBe(200);
    const list = await callRoute(
      galleryItemsRoute.GET,
      '/api/admin/gallery-items?gallery=fun-club',
      send(session),
    );
    const items = (
      (await list.json()) as {
        items: { id: string; position: number; caption: { es: string } | null }[];
      }
    ).items;
    expect(items.map((i) => [i.id, i.position])).toEqual([
      [second.item.id, 0],
      [first.item.id, 1],
    ]);
    expect(items[0]?.caption).toEqual({ es: 'Fin del concierto' });

    // El nuevo orden tiene que traer todas las fotos de la galería, sin repetir.
    const partial = await callRoute(galleryOrderRoute.POST, '/api/admin/gallery-items/order', {
      method: 'POST',
      body: { gallery_id: 'fun-club', ids: [first.item.id, first.item.id] },
      ...send(session),
    });
    expect(partial.status).toBe(400);

    const removed = await callRoute(
      galleryItemIdRoute.DELETE,
      `/api/admin/gallery-items/${first.item.id}`,
      { method: 'DELETE', params: { id: first.item.id }, ...send(session) },
    );
    expect(removed.status).toBe(204);
    expect(storage.files.has(a.path)).toBe(true);

    const actions = (await t.db.select().from(auditLog)).map((row) => row.action);
    expect(actions).toEqual(
      expect.arrayContaining(['content.created', 'content.updated', 'content.deleted']),
    );
  });

  it('sin sesión o sin CSRF no se tocan las galerías', async () => {
    const session = await admin();
    expect(
      (await callRoute(galleryItemsRoute.GET, '/api/admin/gallery-items?gallery=x')).status,
    ).toBe(401);
    const noCsrf = await callRoute(galleryItemsRoute.POST, '/api/admin/gallery-items', {
      method: 'POST',
      cookie: session.cookie,
      body: { gallery_id: 'x', media_id: 'y' },
    });
    expect(noCsrf.status).toBe(403);
  });
});

describe('CU-17 · biblioteca: usos, borrado protegido y sustitución', () => {
  it('un archivo en uso no se borra (409) y se ve dónde se usa', async () => {
    const session = await admin();
    await t.db
      .insert(galleries)
      .values({ id: 'ensayo', slug: 'ensayo', title: { es: 'Ensayo' }, status: 'draft' });
    const photo = await uploadImage(session, 'ensayo');
    const added = await callRoute(galleryItemsRoute.POST, '/api/admin/gallery-items', {
      method: 'POST',
      body: { gallery_id: 'ensayo', media_id: photo.id },
      ...send(session),
    });
    const item = ((await added.json()) as { item: { id: string } }).item;

    expect((await usages(session))[photo.id]).toMatchObject([
      { entity: 'gallery_items', id: 'ensayo', label: 'Ensayo', href: '/admin/gallery/ensayo' },
    ]);
    const del = () =>
      callRoute(mediaIdRoute.DELETE, `/api/admin/media/${photo.id}`, {
        method: 'DELETE',
        params: { id: photo.id },
        ...send(session),
      });
    expect((await del()).status).toBe(409);
    expect(storage.files.has(photo.path)).toBe(true);

    await callRoute(galleryItemIdRoute.DELETE, `/api/admin/gallery-items/${item.id}`, {
      method: 'DELETE',
      params: { id: item.id },
      ...send(session),
    });
    expect((await usages(session))[photo.id]).toBeUndefined();
    expect((await del()).status).toBe(204);
    expect(storage.files.has(photo.path)).toBe(false);
  });

  it('sustituir conserva el id, el nombre y el alt, y borra el archivo anterior', async () => {
    const session = await admin();
    const rider = await uploadRider(session, '1');
    expect(rider.path).toBe('public/media/docs/rider-tecnico-v1.pdf');

    const replace = (id: string, fd: FormData) =>
      callRoute(mediaReplaceRoute.POST, `/api/admin/media/${id}/replace`, {
        method: 'POST',
        params: { id },
        formData: fd,
        ...send(session),
      });

    const fd = new FormData();
    fd.set('kind', 'document');
    fd.set('version', '2');
    fd.set('file', new File([pdf(80)], 'Rider nuevo.pdf', { type: 'application/pdf' }));
    const res = await replace(rider.id, fd);
    expect(res.status).toBe(200);
    const replaced = ((await res.json()) as { item: MediaRow & { size: number } }).item;
    expect(replaced).toMatchObject({
      id: rider.id,
      path: 'public/media/docs/rider-tecnico-v2.pdf',
      size: 80,
    });
    expect([...storage.files.keys()]).toEqual([replaced.path]);

    // Datos no válidos: 400 sin tocar el repositorio ni la fila (antes se borraba el anterior).
    const badFilter = new FormData();
    badFilter.set('kind', 'document');
    badFilter.set('version', '3');
    badFilter.set('bw_filter', 'sepia(1)');
    badFilter.set('file', new File([pdf(90)], 'r.pdf', { type: 'application/pdf' }));
    expect((await replace(rider.id, badFilter)).status).toBe(400);
    expect([...storage.files.keys()]).toEqual([replaced.path]);

    // Un documento necesita versión nueva; una imagen no puede sustituir a un documento.
    const sameKindNoVersion = new FormData();
    sameKindNoVersion.set('kind', 'document');
    sameKindNoVersion.set('file', new File([pdf()], 'x.pdf', { type: 'application/pdf' }));
    expect((await replace(rider.id, sameKindNoVersion)).status).toBe(400);
    const wrongKind = new FormData();
    wrongKind.set('kind', 'image');
    wrongKind.set('file', new File([new Uint8Array(PNG)], 'x.png', { type: 'image/png' }));
    expect((await replace(rider.id, wrongKind)).status).toBe(400);

    const photo = await uploadImage(session, 'retrato');
    const noSize = new FormData();
    noSize.set('kind', 'image');
    noSize.set('file', new File([new Uint8Array(PNG)], 'x.png', { type: 'image/png' }));
    expect((await replace(photo.id, noSize)).status).toBe(400);
    const newPhoto = new FormData();
    newPhoto.set('kind', 'image');
    newPhoto.set('width', '1200');
    newPhoto.set('height', '900');
    newPhoto.set('file', new File([new Uint8Array(PNG)], 'otra.png', { type: 'image/png' }));
    const photoRes = await replace(photo.id, newPhoto);
    expect(photoRes.status).toBe(200);
    const newRow = ((await photoRes.json()) as { item: MediaRow & { width: number } }).item;
    expect(newRow).toMatchObject({ id: photo.id, alt: { es: 'Foto retrato' }, width: 1200 });
    expect(storage.files.has(photo.path)).toBe(false);
    expect(storage.files.has(newRow.path)).toBe(true);

    const actions = (await t.db.select().from(auditLog)).map((row) => row.action);
    expect(actions.filter((a) => a === 'media.replaced')).toHaveLength(2);
  });

  it('el panel ve el archivo antes de publicarse (miniaturas)', async () => {
    const session = await admin();
    const photo = await uploadImage(session, 'mini');
    const res = await callRoute(mediaFileRoute.GET, `/api/admin/media/${photo.id}/file`, {
      params: { id: photo.id },
      ...send(session),
    });
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('image/png');
    expect(res.headers.get('content-security-policy')).toContain('sandbox');
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(new Uint8Array(PNG));

    // Desde la biblioteca solo se editan alt, crédito y filtro: ni la ruta ni el tipo.
    const patch = (body: Record<string, unknown>) =>
      callRoute(mediaIdRoute.PATCH, `/api/admin/media/${photo.id}`, {
        method: 'PATCH',
        params: { id: photo.id },
        body,
        ...send(session),
      });
    expect((await patch({ content_type: 'text/html' })).status).toBe(400);
    expect((await patch({ path: 'src/assets/media/2026/otra.png' })).status).toBe(400);
    expect((await patch({ credit: 'Foto: prueba' })).status).toBe(200);
    const anonymous = await callRoute(mediaFileRoute.GET, `/api/admin/media/${photo.id}/file`, {
      params: { id: photo.id },
    });
    expect(anonymous.status).toBe(401);
  });
});

describe('subida por trozos de archivos grandes', () => {
  const big = () => {
    const data = pdf(UPLOAD_CHUNK_BYTES + 1000);
    data[UPLOAD_CHUNK_BYTES + 10] = 42;
    return data;
  };

  async function start(session: Session, body: Record<string, unknown>) {
    const res = await callRoute(uploadsRoute.POST, '/api/admin/uploads', {
      method: 'POST',
      body,
      ...send(session),
    });
    return res;
  }

  function chunk(session: Session, id: string, index: number, data: Uint8Array) {
    const fd = new FormData();
    fd.set('chunk', new Blob([new Uint8Array(data)]), `${index}.part`);
    return callRoute(chunkRoute.POST, `/api/admin/uploads/${id}/${index}`, {
      method: 'POST',
      params: { id, index: String(index) },
      formData: fd,
      ...send(session),
    });
  }

  function complete(session: Session, id: string) {
    return callRoute(completeRoute.POST, `/api/admin/uploads/${id}/complete`, {
      method: 'POST',
      params: { id },
      ...send(session),
    });
  }

  it('junta los trozos y sube el archivo entero; la subida se borra al terminar', async () => {
    const session = await admin();
    const data = big();
    const opened = await start(session, {
      filename: 'Dossier A-49.pdf',
      content_type: 'application/pdf',
      size: data.byteLength,
      fields: { kind: 'document', version: '3' },
    });
    expect(opened.status).toBe(201);
    const { upload } = (await opened.json()) as { upload: { id: string; chunks: number } };
    expect(upload.chunks).toBe(2);

    // Sin todos los trozos no se termina; un trozo de tamaño incorrecto no se acepta.
    expect((await chunk(session, upload.id, 0, data.slice(0, UPLOAD_CHUNK_BYTES))).status).toBe(
      204,
    );
    expect((await complete(session, upload.id)).status).toBe(400);
    expect((await chunk(session, upload.id, 1, data.slice(0, 10))).status).toBe(400);
    expect((await chunk(session, upload.id, 2, data.slice(0, 10))).status).toBe(400);
    expect((await chunk(session, upload.id, 1, data.slice(UPLOAD_CHUNK_BYTES))).status).toBe(204);

    const done = await complete(session, upload.id);
    expect(done.status).toBe(201);
    const item = ((await done.json()) as { item: MediaRow & { size: number } }).item;
    expect(item).toMatchObject({
      path: 'public/media/docs/dossier-a-49-v3.pdf',
      size: data.byteLength,
    });
    expect(storage.files.get(item.path)).toEqual(data);
    expect(await t.db.select().from(uploads)).toHaveLength(0);
  });

  it('sirve también para sustituir, y nadie más puede mandar trozos a tu subida', async () => {
    const session = await admin();
    const rider = await uploadRider(session, '1');
    const data = big();
    const opened = await start(session, {
      filename: 'rider.pdf',
      content_type: 'application/pdf',
      size: data.byteLength,
      fields: { kind: 'document', version: '2' },
      replace_id: rider.id,
    });
    const { upload } = (await opened.json()) as { upload: { id: string } };

    const otherBoot = await bootstrapAdmin(t.db, {
      email: 'otra@a49.test',
      name: 'Eva',
      force: true,
    });
    const other = await acceptInviteFlow(
      otherBoot.token,
      'otra-clave-sevilla-2026',
      otherBoot.email,
    );
    expect((await chunk(other, upload.id, 0, data.slice(0, UPLOAD_CHUNK_BYTES))).status).toBe(404);

    await chunk(session, upload.id, 0, data.slice(0, UPLOAD_CHUNK_BYTES));
    await chunk(session, upload.id, 1, data.slice(UPLOAD_CHUNK_BYTES));
    const done = await complete(session, upload.id);
    expect(done.status).toBe(200);
    const item = ((await done.json()) as { item: MediaRow }).item;
    expect(item).toMatchObject({ id: rider.id, path: 'public/media/docs/rider-tecnico-v2.pdf' });
    expect([...storage.files.keys()]).toEqual([item.path]);
  });

  it('rechaza un archivo por encima del máximo de su tipo antes de recibir nada', async () => {
    const session = await admin();
    const res = await start(session, {
      filename: 'enorme.pdf',
      content_type: 'application/pdf',
      size: 40_000_001,
      fields: { kind: 'document', version: '1' },
    });
    expect(res.status).toBe(413);
  });
});

describe('textos de las páginas (bloques) desde el panel', () => {
  it('cambia título, párrafos y foto; no deja quitar lo que la página necesita', async () => {
    const session = await admin();
    const photo = await uploadImage(session, 'escenario');
    const other = await uploadImage(session, 'otra');
    await t.db.insert(sections).values({
      id: 'escenario',
      sort_order: 4,
      title: { es: 'Del ensayo\nal escenario' },
      paragraphs: [
        { text: { es: 'Primero' }, lead: true },
        { key: 'instrumentos', text: { es: 'Seis instrumentos' } },
      ],
      image_id: photo.id,
      status: 'published',
    });

    const list = await callRoute(sectionsRoute.GET, '/api/admin/sections', send(session));
    expect(((await list.json()) as { items: { id: string }[] }).items.map((i) => i.id)).toEqual([
      'escenario',
    ]);

    const patch = (body: unknown) =>
      callRoute(sectionIdRoute.PATCH, '/api/admin/sections/escenario', {
        method: 'PATCH',
        params: { id: 'escenario' },
        body,
        ...send(session),
      });

    const ok = await patch({
      title: { es: 'Del ensayo\nal directo' },
      paragraphs: [
        { key: 'instrumentos', text: { es: 'Seis instrumentos y voces' } },
        { text: { es: 'Nuevo párrafo' }, lead: true },
      ],
      image_id: other.id,
    });
    expect(ok.status).toBe(200);
    const item = (
      (await ok.json()) as {
        item: {
          title: { es: string };
          paragraphs: { key?: string }[];
          image_id: string;
          status: string;
        };
      }
    ).item;
    expect(item.title.es).toBe('Del ensayo\nal directo');
    expect(item.paragraphs.map((p) => p.key ?? null)).toEqual(['instrumentos', null]);
    expect(item.image_id).toBe(other.id);
    expect(item.status).toBe('published');
    expect((await usages(session))[other.id]).toMatchObject([
      { entity: 'sections', id: 'escenario', href: '/admin/bloques/escenario' },
    ]);

    // Sin el párrafo con clave, sin foto o pasando el bloque a borrador: no.
    expect((await patch({ paragraphs: [{ text: { es: 'Solo uno' } }] })).status).toBe(400);
    expect((await patch({ image_id: null })).status).toBe(400);
    expect((await patch({ status: 'draft' })).status).toBe(400);
    expect((await patch({ paragraphs: [{ key: 'instrumentos', text: { es: '' } }] })).status).toBe(
      400,
    );

    const actions = (await t.db.select().from(auditLog)).map((row) => row.action);
    expect(actions).toContain('content.updated');
  });
});
