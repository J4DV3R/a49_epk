import type { Database } from '@core/db/client';
import {
  concerts,
  epkAssets,
  galleries,
  galleryItems,
  members,
  posts,
  press,
  sections,
} from '@core/db/schema';
import type { Id } from '@core/domain/types';
import { LOGO_MEDIA_ID, SHARE_IMAGE_MEDIA_ID } from './brandIds';

/**
 * Dónde se usa cada archivo de la biblioteca: lo muestra el panel ("Se usa en…") y evita borrar
 * un archivo que la web necesita. Cada uso enlaza a la página del panel donde se cambia.
 */
export interface MediaUsage {
  /** Tabla que lo usa. */
  entity: string;
  /** Registro que lo usa. */
  id: Id;
  /** Nombre legible del registro. */
  label: string;
  /** Campo que lo usa (`poster_id`…), si el registro tiene varios; el panel pone su etiqueta. */
  field: string | null;
  /** Página del panel donde se edita, si la hay. */
  href: string | null;
}

type Localized = { es?: string | null; en?: string | null } | null | undefined;

const text = (value: Localized): string => value?.es || value?.en || '';

/** Usos de todos los archivos, por id de archivo. */
export async function mediaUsages(db: Database): Promise<Record<Id, MediaUsage[]>> {
  const out: Record<Id, MediaUsage[]> = {};
  const add = (mediaId: Id | null | undefined, usage: MediaUsage) => {
    if (!mediaId) return;
    (out[mediaId] ??= []).push(usage);
  };
  const edit = (module: string, id: Id) => `/admin/${module}/${encodeURIComponent(id)}`;

  const [
    concertRows,
    memberRows,
    pressRows,
    galleryRows,
    itemRows,
    postRows,
    epkRows,
    sectionRows,
  ] = await Promise.all([
    db
      .select({
        id: concerts.id,
        name: concerts.name,
        poster: concerts.poster_id,
        report: concerts.report_image_id,
      })
      .from(concerts),
    db.select({ id: members.id, name: members.name, photo: members.photo_id }).from(members),
    db.select({ id: press.id, outlet: press.outlet, photo: press.photo_id }).from(press),
    db
      .select({ id: galleries.id, title: galleries.title, cover: galleries.cover_id })
      .from(galleries),
    db
      .select({ gallery: galleryItems.gallery_id, media: galleryItems.media_id })
      .from(galleryItems),
    db.select({ id: posts.id, title: posts.title, cover: posts.cover_id }).from(posts),
    db
      .select({ id: epkAssets.id, title: epkAssets.title, media: epkAssets.media_id })
      .from(epkAssets),
    db.select({ id: sections.id, title: sections.title, image: sections.image_id }).from(sections),
  ]);

  for (const row of concertRows) {
    add(row.poster, {
      entity: 'concerts',
      id: row.id,
      label: text(row.name),
      field: 'poster_id',
      href: edit('concerts', row.id),
    });
    add(row.report, {
      entity: 'concerts',
      id: row.id,
      label: text(row.name),
      field: 'report_image_id',
      href: edit('concerts', row.id),
    });
  }
  for (const row of memberRows) {
    add(row.photo, {
      entity: 'members',
      id: row.id,
      label: row.name,
      field: null,
      href: edit('members', row.id),
    });
  }
  for (const row of pressRows) {
    add(row.photo, {
      entity: 'press',
      id: row.id,
      label: row.outlet,
      field: null,
      href: edit('press', row.id),
    });
  }
  const galleryTitles = new Map(galleryRows.map((row) => [row.id, text(row.title)]));
  for (const row of galleryRows) {
    add(row.cover, {
      entity: 'galleries',
      id: row.id,
      label: text(row.title),
      field: 'cover_id',
      href: edit('gallery', row.id),
    });
  }
  for (const row of itemRows) {
    add(row.media, {
      entity: 'gallery_items',
      id: row.gallery,
      label: galleryTitles.get(row.gallery) ?? row.gallery,
      field: null,
      href: edit('gallery', row.gallery),
    });
  }
  for (const row of postRows) {
    add(row.cover, {
      entity: 'posts',
      id: row.id,
      label: text(row.title),
      field: null,
      href: edit('news', row.id),
    });
  }
  for (const row of epkRows) {
    add(row.media, {
      entity: 'epk_assets',
      id: row.id,
      label: text(row.title),
      field: null,
      href: edit('epk', row.id),
    });
  }
  for (const row of sectionRows) {
    add(row.image, {
      entity: 'sections',
      id: row.id,
      label: text(row.title),
      field: null,
      href: `/admin/bloques/${encodeURIComponent(row.id)}`,
    });
  }
  // El logo y la imagen para compartir los usa siempre la web (se sustituyen, no se borran).
  add(LOGO_MEDIA_ID, { entity: 'site', id: 'logo', label: '', field: 'site_logo', href: null });
  add(SHARE_IMAGE_MEDIA_ID, {
    entity: 'site',
    id: 'og',
    label: '',
    field: 'site_share_image',
    href: null,
  });
  return out;
}

/** Usos de un archivo (vacío si no se usa). */
export async function usagesOf(db: Database, mediaId: Id): Promise<MediaUsage[]> {
  return (await mediaUsages(db))[mediaId] ?? [];
}
