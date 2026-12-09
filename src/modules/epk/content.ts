import { listMedia } from '@core/content/media';
import { listSections } from '@core/content/sections';
import type { Locale } from '@core/i18n/locales';
import { listEpkAssets } from './schema';
import { DOC_KINDS, epkBios, epkFiles, KIT_KINDS, type EpkBio, type EpkFile } from './view';

export interface EpkContent {
  bios: EpkBio[];
  kit: EpkFile[];
  docs: EpkFile[];
}

/** Todo lo que el EPK enseña en un idioma. */
export async function epkContent(locale: Locale): Promise<EpkContent> {
  const [sections, assets, media] = await Promise.all([
    listSections(),
    listEpkAssets(),
    listMedia(),
  ]);
  const files = epkFiles(assets, media, locale);
  return {
    bios: epkBios(sections, locale),
    kit: files.filter((f) => KIT_KINDS.includes(f.kind)),
    docs: files.filter((f) => DOC_KINDS.includes(f.kind)),
  };
}

export function hasEpkContent({ bios, kit, docs }: EpkContent): boolean {
  return bios.length > 0 || kit.length > 0 || docs.length > 0;
}
