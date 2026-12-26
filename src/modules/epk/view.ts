import type { Media } from '@core/content/media';
import { inLocale } from '@core/content/localized';
import type { Section } from '@core/content/sections';
import { isItemVisible } from '@core/domain/visibility';
import type { Locale } from '@core/i18n/locales';
import type { EpkAsset, EpkAssetKind } from './schema';

/**
 * Reglas del EPK. Las bios son las secciones de texto `bio-corta` y `bio-larga` (las escribe o
 * aprueba la banda, `docs/fuentes.md` §8 duda 1). Los archivos son los `epk_assets` publicados
 * cuyo archivo existe. Sin bios ni archivos, el EPK no existe.
 */
export const BIO_SECTIONS = ['bio-corta', 'bio-larga'] as const;

/** Lo que va en el kit de prensa (y en su ZIP). */
export const KIT_KINDS: readonly EpkAssetKind[] = ['dossier', 'photo', 'logo'];
/** Bloque "Rider técnico": rider, stage plot y hospitality, con versión y fecha (RF-22). */
export const DOC_KINDS: readonly EpkAssetKind[] = ['rider', 'stage_plot', 'hospitality'];

export interface EpkBio {
  id: string;
  title: string;
  paragraphs: string[];
}

export interface EpkFile {
  id: string;
  kind: EpkAssetKind;
  title: string;
  /** Ruta pública del archivo. */
  href: string;
  /** Nombre con el que se descarga (y con el que va en el ZIP). */
  filename: string;
  contentType: string;
  size?: number | undefined;
  version?: string | undefined;
  issuedOn?: string | undefined;
}

/** Bios con texto en el idioma, en el orden corta → larga. */
export function epkBios(sections: readonly Section[], locale: Locale): EpkBio[] {
  return BIO_SECTIONS.flatMap((id) => {
    const section = sections.find((s) => s.id === id);
    if (!section || section.status !== 'published') return [];
    const title = inLocale(section.title, locale);
    const paragraphs = section.paragraphs.flatMap((p) => inLocale(p.text, locale) ?? []);
    return title && paragraphs.length > 0 ? [{ id, title, paragraphs }] : [];
  });
}

const EXTENSIONS: Record<string, string> = {
  'application/pdf': 'pdf',
  'application/zip': 'zip',
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/svg+xml': 'svg',
  'image/webp': 'webp',
};

function extensionOf(media: Media): string {
  return EXTENSIONS[media.content_type] ?? media.path.split('.').pop() ?? 'bin';
}

/** Nombre de descarga: `a49-<id>[-v<versión>].<ext>`; el dossier, `dossier-a49` (USR 2026-12-26). */
export function downloadName(asset: EpkAsset, media: Media): string {
  const version = asset.version ? `-v${asset.version.replace(/[^\w.-]+/g, '-')}` : '';
  const name = asset.kind === 'dossier' ? `${asset.id}-a49` : `a49-${asset.id}`;
  return `${name}${version}.${extensionOf(media)}`;
}

/** Archivos del EPK visibles en el idioma: publicados, con título y con su archivo. */
export function epkFiles(
  assets: readonly EpkAsset[],
  media: ReadonlyMap<string, Media>,
  locale: Locale,
): EpkFile[] {
  const visible = isItemVisible<EpkAsset>(locale, (a) => [a.title]);
  return assets.flatMap((asset) => {
    const file = media.get(asset.media_id);
    const title = inLocale(asset.title, locale);
    if (!visible.isSatisfiedBy(asset) || !file || !title) return [];
    return [
      {
        id: asset.id,
        kind: asset.kind,
        title,
        href: file.path,
        filename: downloadName(asset, file),
        contentType: file.content_type,
        size: file.size ?? undefined,
        version: asset.version ?? undefined,
        issuedOn: asset.issued_on ?? undefined,
      },
    ];
  });
}

/** Tamaño legible en español (`820 KB`, `2,4 MB`). */
export function formatSize(bytes: number, locale: Locale): string {
  const format = (value: number, digits: number) =>
    new Intl.NumberFormat(locale, { maximumFractionDigits: digits }).format(value);
  if (bytes < 1024 * 1024) return `${format(Math.max(1, Math.round(bytes / 1024)), 0)} KB`;
  return `${format(bytes / (1024 * 1024), 1)} MB`;
}
