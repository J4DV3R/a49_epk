import { content as siteContent, type ContentService } from '@core/content';
import type { Locale } from '@core/i18n/locales';
import { concertsEventInputs } from '@modules/concerts/jsonld';
import { membersJsonLdInputs } from '@modules/members/jsonld';
import { pressSubjectOfInputs } from '@modules/press/jsonld';
import { JsonLdFactory } from './jsonld/factory';
import type { JsonLdNode } from './types';

/**
 * JSON-LD de la portada: la banda (`MusicGroup`) con sus miembros, la prensa (`subjectOf`) y los
 * conciertos (`event`), aportados por cada módulo desde su `jsonld.ts` (ADR-0003 §4), y el sitio
 * (`WebSite`), de donde Google toma el nombre que enseña en los resultados.
 */

export interface HomeJsonLdOptions {
  locale: Locale;
  /** Instante del build: decide qué conciertos son futuros (`offers`). */
  now?: Date;
  content?: ContentService;
}

export async function homeJsonLd({
  locale,
  now = new Date(),
  content = siteContent,
}: HomeJsonLdOptions): Promise<JsonLdNode[]> {
  const [members, subjectOf, events] = await Promise.all([
    membersJsonLdInputs(locale, content),
    pressSubjectOfInputs(content),
    concertsEventInputs(locale, now, content),
  ]);
  const factory = new JsonLdFactory({ locale, now });
  return [
    factory.create('MusicGroup', { members, subjectOf, events }),
    factory.create('WebSite', {}),
  ];
}
