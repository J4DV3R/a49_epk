import { content as defaultContent, type ContentService } from '@core/content/ContentService';
import { inLocale } from '@core/content/localized';
import { largestVariant, type Media } from '@core/content/media';
import type { Id } from '@core/domain/types';
import { isItemVisible } from '@core/domain/visibility';
import type { Locale } from '@core/i18n/locales';
import { JsonLdFactory } from '@core/seo/jsonld/factory';
import type { PersonInput } from '@core/seo/jsonld/types';
import type { JsonLdNode } from '@core/seo/types';
import { instagramUrl, listMembers, type Member } from './schema';

const sameAs = (member: Member) =>
  member.instagram ? [instagramUrl(member.instagram)] : undefined;

/** Entradas `PersonInput` de los miembros visibles en `locale` para `MusicGroup`. */
export async function membersJsonLdInputs(
  locale: Locale,
  service: ContentService = defaultContent,
): Promise<PersonInput[]> {
  const items = await listMembers(service);
  const visible = isItemVisible<Member>(locale, (m) => [m.role]);
  return items
    .filter((m) => visible.isSatisfiedBy(m))
    .map((m) => ({ name: m.name, sameAs: sameAs(m) }));
}

/** Nodo JSON-LD `Person` para la ficha individual de un miembro (WP13). */
export function memberJsonLd(
  member: Member,
  locale: Locale,
  media: ReadonlyMap<Id, Media>,
  path?: string,
): JsonLdNode {
  const photo = member.photo_id ? media.get(member.photo_id) : undefined;
  const bio = member.bio ? inLocale(member.bio, locale) : undefined;
  return new JsonLdFactory({ locale }).create('Person', {
    name: member.name,
    path,
    image: photo ? largestVariant(photo).path : undefined,
    description: bio,
    sameAs: sameAs(member),
  });
}
