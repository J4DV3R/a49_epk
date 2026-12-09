import { content as defaultContent, type ContentService } from '@core/content/ContentService';
import type { CreativeWorkInput } from '@core/seo/jsonld/types';
import { listPress } from './schema';

/** Menciones de prensa traducidas a `CreativeWorkInput` para `MusicGroup.subjectOf`. */
export async function pressSubjectOfInputs(
  service: ContentService = defaultContent,
): Promise<CreativeWorkInput[]> {
  const items = await listPress(service);
  return items.map((p) => ({ headline: p.title, url: p.url, publisher: p.outlet }));
}
