import { z } from 'astro/zod';
import { content as defaultContent, type ContentService } from '@core/content/ContentService';
import {
  isoDateSchema,
  publicationStatusSchema,
  slugId,
  sortOrderSchema,
  trimmedText,
} from '@core/content/fields';
import { localized } from '@core/content/localized';
import { epkAssets } from '@core/db/schema';
import { epkAssetsBase } from '@core/db/zod';

const localizedText = z.strictObject(localized(trimmedText).shape);

export const EPK_ASSET_KINDS = epkAssets.kind.enumValues;
export type EpkAssetKind = (typeof EPK_ASSET_KINDS)[number];

const assetFields = {
  id: slugId,
  kind: z.enum(EPK_ASSET_KINDS),
  title: localizedText,
  media_id: slugId,
  /** Versión del documento (`7`, `2026-1`…). */
  version: trimmedText.nullable().optional(),
  /** Fecha de esa versión. */
  issued_on: isoDateSchema.nullable().optional(),
  sort_order: sortOrderSchema,
  /** Solo se publica lo que la banda ha aprobado (RF-22). */
  status: publicationStatusSchema,
};

/** Archivos del EPK refinados sobre `epkAssetsBase.insert` (ADR-0003 §4). */
export const epkAssetSchema = epkAssetsBase.insert.extend(assetFields).strict();
export const epkAssetCreateSchema = epkAssetsBase.insert
  .extend({ ...assetFields, id: slugId.optional() })
  .strict();
export const epkAssetUpdateSchema = epkAssetsBase.update
  .extend({
    kind: assetFields.kind.optional(),
    title: localizedText.optional(),
    media_id: slugId.optional(),
    version: assetFields.version,
    issued_on: assetFields.issued_on,
    sort_order: sortOrderSchema.optional(),
    status: publicationStatusSchema.optional(),
  })
  .strict();

export type EpkAsset = z.infer<typeof epkAssetSchema>;

/** Archivos del EPK publicados (colección `epk_assets`), por `sort_order`. */
export async function listEpkAssets(service: ContentService = defaultContent): Promise<EpkAsset[]> {
  const items = await service.list('epk_assets', epkAssetSchema);
  return items.sort((a, b) => a.sort_order - b.sort_order);
}
