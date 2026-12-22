import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { uploadFieldsFrom } from '@core/content/mediaUpload';
import { media } from '@core/db/schema';
import { createTestDatabase, type TestDatabase } from '@core/db/testing';
import { ConcertsRepository } from './concerts/repository';
import { registry } from './index';
import { MembersRepository } from './members/repository';
import { VenuesRepository } from './venues/repository';

/** Lo que haría fallar la generación de la web se rechaza al guardar, señalando el campo. */

let t: TestDatabase;
const db = () => t.db;

beforeAll(async () => {
  t = await createTestDatabase();
});
afterAll(() => t.close());
beforeEach(async () => {
  await t.reset();
  await t.db.insert(media).values({
    id: 'foto',
    kind: 'image',
    path: '/img/foto.webp',
    content_type: 'image/webp',
    width: 10,
    height: 10,
    alt: { es: 'Foto' },
  });
});

const concert = {
  slug: 'sala-nueva-2027-03-05',
  date: '2027-03-05',
  name: { es: 'A-49 en la sala nueva' },
  event_status: 'scheduled',
  lineup: ['A-49'],
  status: 'published',
};

describe('salas desde el panel', () => {
  it('se crea una sala (España por defecto), se anuncia un concierto en ella y no se borra en uso', async () => {
    expect(registry.get('venues')?.audience).toBe('admin');
    expect(registry.list('public').map((m) => m.key)).not.toContain('venues');

    const venues = new VenuesRepository(db);
    const concerts = new ConcertsRepository(db);
    const venue = await venues.create({ name: 'Sala Nueva', city: 'Cádiz' });
    expect(venue.country).toBe('ES');
    await venues.update(venue.id, { country: 'PT' });
    // Cambiar otro campo no devuelve el país a su valor por defecto.
    expect((await venues.update(venue.id, { city: 'Faro' })).country).toBe('PT');

    await concerts.create({ ...concert, venue_id: venue.id });
    await expect(venues.delete(venue.id)).rejects.toMatchObject({ status: 409 });
  });
});

describe('reglas al guardar', () => {
  it('guardar sin cambios devuelve el registro como estaba, sin error', async () => {
    const venues = new VenuesRepository(db);
    const venue = await venues.create({ name: 'Sala', city: 'Sevilla' });
    expect(await venues.update(venue.id, {})).toEqual(venue);
    await expect(venues.update('no-existe', {})).rejects.toMatchObject({ status: 404 });
  });

  it('rechaza un correo, la otra banda o "A-49 Sevilla" en cualquier texto', async () => {
    const venue = await new VenuesRepository(db).create({ name: 'Sala', city: 'Sevilla' });
    const concerts = new ConcertsRepository(db);
    const saved = await concerts.create({ ...concert, venue_id: venue.id });
    await expect(
      concerts.update(saved.id, { description: { es: 'Reservas en sala@ejemplo.com' } }),
    ).rejects.toMatchObject({
      status: 400,
      code: 'unpublishable',
      fields: ['description.es'],
    });
    await expect(
      concerts.create({ ...concert, slug: 'b', venue_id: venue.id, lineup: ['A-49 Sevilla'] }),
    ).rejects.toMatchObject({ fields: ['lineup.0'] });
    expect(() => uploadFieldsFrom({ kind: 'image', alt_es: 'a49rockband en directo' })).toThrow(
      expect.objectContaining({ code: 'unpublishable', fields: ['alt.es'] }),
    );
  });

  it('un miembro publicado necesita foto, también si solo se cambia el estado', async () => {
    const members = new MembersRepository(db);
    const ana = { slug: 'ana', name: 'Ana', role: { es: 'Voz' }, sort_order: 1 };
    const photoError = { issues: [expect.objectContaining({ path: ['photo_id'] })] };
    await expect(members.create({ ...ana, status: 'published' })).rejects.toMatchObject(photoError);
    const draft = await members.create({ ...ana, status: 'draft' });
    await expect(members.update(draft.id, { status: 'published' })).rejects.toMatchObject(
      photoError,
    );
    await members.update(draft.id, { photo_id: 'foto' });
    expect((await members.update(draft.id, { status: 'published' })).status).toBe('published');
    await expect(members.update(draft.id, { photo_id: null })).rejects.toMatchObject(photoError);
  });

  it('comprueba el concierto completo aunque solo llegue un campo', async () => {
    const venue = await new VenuesRepository(db).create({ name: 'Sala', city: 'Sevilla' });
    const concerts = new ConcertsRepository(db);
    const { id } = await concerts.create({ ...concert, venue_id: venue.id });
    await expect(concerts.update(id, { doors_at: '2027-03-06T20:30+01:00' })).rejects.toMatchObject(
      { issues: [expect.objectContaining({ path: ['doors_at'] })] },
    );
    await expect(
      concerts.update(id, { report_title: { es: 'Crónica' }, report: { es: 'Texto' } }),
    ).rejects.toMatchObject({ issues: [expect.objectContaining({ path: ['report_image_id'] })] });
    await expect(concerts.update('no-existe', { status: 'draft' })).rejects.toMatchObject({
      status: 404,
    });
  });
});
