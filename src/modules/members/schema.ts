import { z } from 'astro/zod';
import { content as defaultContent, type ContentService } from '@core/content/ContentService';
import {
  publicationStatusSchema,
  slugId,
  sortOrderSchema,
  trimmedText,
} from '@core/content/fields';
import { localized } from '@core/content/localized';
import { membersBase } from '@core/db/zod';
import { isItemVisible } from '@core/domain/visibility';
import type { Locale } from '@core/i18n/locales';

const localizedText = z.strictObject(localized(trimmedText).shape);

const memberFields = {
  id: slugId,
  slug: slugId,
  name: trimmedText,
  role: localizedText,
  /** Bio individual: sin ella no hay ficha de miembro (R-04b). */
  bio: localizedText.nullable().optional(),
  photo_id: slugId.nullable().optional(),
  sort_order: sortOrderSchema,
  status: publicationStatusSchema,
};

/** Esquema de miembro refinado sobre `membersBase.insert` (ADR-0003 §4). */
export const memberSchema = membersBase.insert.extend(memberFields).strict();
export const memberCreateSchema = membersBase.insert
  .extend({ ...memberFields, id: slugId.optional() })
  .strict();
export const memberUpdateSchema = membersBase.update
  .extend({
    slug: slugId.optional(),
    name: trimmedText.optional(),
    role: localizedText.optional(),
    bio: memberFields.bio,
    photo_id: memberFields.photo_id,
    sort_order: sortOrderSchema.optional(),
    status: publicationStatusSchema.optional(),
  })
  .strict();

export type Member = z.infer<typeof memberSchema>;

/** Miembros publicados ordenados por `sort_order`. */
export async function listMembers(service: ContentService = defaultContent): Promise<Member[]> {
  const items = await service.list('members', memberSchema);
  return items.sort((a, b) => a.sort_order - b.sort_order);
}

/** Visibilidad de ficha individual por miembro (R-04b): publicada y con bio en el idioma. */
export function hasMemberPage(member: Member, locale: Locale): boolean {
  return isItemVisible<Member>(locale, (m) => [m.role, m.bio ?? undefined]).isSatisfiedBy(member);
}
