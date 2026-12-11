import { content as defaultContent, type ContentService } from './ContentService';
import { inLocale } from './localized';
import { listMedia } from './media';
import { mediaSource } from './mediaFiles';
import { listSections } from './sections';
import type { Locale } from '@core/i18n/locales';
import { toStaticImage, type MediaAsset } from '@ui/media';
import type { StaticImage } from '@ui/types';

/**
 * Datos de vista compartidos por las páginas públicas (portada y páginas de módulo, WP13):
 * secciones de texto e imágenes con su alt, ya en el idioma de la página. Un texto o un alt que
 * falte hace fallar el build, para que nunca se publique una página a medias.
 */

export interface ViewParagraph {
  key?: string;
  text: string;
  lead?: boolean;
}

export interface ViewSection {
  id: string;
  title: string;
  paragraphs: readonly ViewParagraph[];
  image: StaticImage;
  imageAlt: string;
}

export interface ViewImage {
  image: StaticImage;
  alt: string;
  /** Recurso completo, para enlazar a la variante mayor (visor). */
  asset: MediaAsset;
  /** Filtro de blanco y negro del recurso (`bw_filter`), si lo tiene. */
  tone?: string;
  /** Autor de la foto (`credit`), si consta. */
  credit?: string;
}

interface StoredMedia {
  path: string;
  width?: number | null;
  height?: number | null;
  variants?: readonly { path: string; width: number; height: number }[] | null;
  alt?: { es: string; en?: string | undefined } | null;
  bw_filter?: string | null;
  credit?: string | null;
}

export function toMediaAsset(asset: StoredMedia): MediaAsset {
  return {
    path: asset.path,
    width: asset.width ?? undefined,
    height: asset.height ?? undefined,
    variants: asset.variants ?? undefined,
    source: mediaSource(asset),
  };
}

export interface PageView {
  locale: Locale;
  /** Imagen con su alt; falla si no existe o no tiene alt en el idioma. */
  image(id: string | null | undefined, preferredWidth?: number): ViewImage;
  /** Imagen opcional: `undefined` si no existe o no tiene alt en el idioma. */
  maybeImage(id: string | null | undefined, preferredWidth?: number): ViewImage | undefined;
  /** Sección de texto completa (título, párrafos e imagen); falla si falta algo. */
  section(id: string): ViewSection;
  /** Título de una sección, o `undefined` si no existe en el idioma. */
  sectionTitle(id: string): string | undefined;
}

/** Carga secciones e imágenes una vez y devuelve los accesos de vista de un idioma. */
export async function pageView(
  locale: Locale,
  service: ContentService = defaultContent,
): Promise<PageView> {
  const [sections, media] = await Promise.all([listSections(service), listMedia(service)]);
  const sectionMap = new Map(sections.map((s) => [s.id, s]));

  function maybeImage(id: string | null | undefined, preferredWidth?: number) {
    if (!id) return undefined;
    const asset = media.get(id) as StoredMedia | undefined;
    const alt = asset?.alt ? inLocale(asset.alt, locale) : undefined;
    if (!asset || !alt) return undefined;
    const mediaAsset = toMediaAsset(asset);
    return {
      image: toStaticImage(mediaAsset, preferredWidth),
      alt,
      asset: mediaAsset,
      tone: asset.bw_filter ?? undefined,
      credit: asset.credit ?? undefined,
    };
  }

  function image(id: string | null | undefined, preferredWidth?: number): ViewImage {
    if (!id) throw new Error('Falta el identificador de una imagen');
    if (!media.has(id)) throw new Error(`No existe la imagen "${id}"`);
    const found = maybeImage(id, preferredWidth);
    if (!found) throw new Error(`Falta el alt de "${id}" en "${locale}"`);
    return found;
  }

  function sectionTitle(id: string) {
    const section = sectionMap.get(id);
    return section ? inLocale(section.title, locale) : undefined;
  }

  function section(id: string): ViewSection {
    const found = sectionMap.get(id);
    if (!found) throw new Error(`Falta la sección "${id}"`);
    const title = inLocale(found.title, locale);
    if (!title) throw new Error(`Falta el título de "${id}" en "${locale}"`);
    const { image: img, alt } = image(found.image_id, 1400);
    const paragraphs = found.paragraphs.map((paragraph) => {
      const text = inLocale(paragraph.text, locale);
      if (!text) throw new Error(`Falta un párrafo de "${id}" en "${locale}"`);
      return { key: paragraph.key, text, lead: paragraph.lead };
    });
    return { id: found.id, title, paragraphs, image: img, imageAlt: alt };
  }

  return { locale, image, maybeImage, section, sectionTitle };
}
