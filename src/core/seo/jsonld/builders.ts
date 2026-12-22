import type { SiteConfig } from '@core/config/site';
import { inLocale, type Localized } from '@core/content/localized';
import { concertStatus, isUpcoming } from '@core/domain/concertStatus';
import { toSchemaDate } from '@core/domain/dates';
import type { EventStatus } from '@core/domain/enums';
import type { Locale } from '@core/i18n/locales';
import type { JsonLdNode } from '../types';
import { absoluteUrl, pageUrl, resourceUrl } from '../url';
import type {
  BreadcrumbListInput,
  CreativeWorkInput,
  JsonLdBuilder,
  JsonLdContext,
  MusicEventInput,
  MusicGroupInput,
  NewsArticleInput,
  OfferInput,
  PersonInput,
  PlaceInput,
  WebSiteInput,
} from './types';

/**
 * Builders de JSON-LD (schema.org), uno por tipo. Reproducen el JSON-LD de la web actual
 * (`main:index.html`) con las decisiones del ADR 0002 §5:
 * - sin correo; `alternateName` y `disambiguatingDescription` de `site.ts`;
 * - la prensa como `subjectOf` de tipo `CreativeWork`;
 * - la hora de puertas solo en `doorTime`; sin hora de inicio, `startDate` lleva solo la fecha;
 * - `offers` solo en conciertos futuros que no estén cancelados.
 */

const SCHEMA = 'https://schema.org/';

/** `event_status` del modelo (`domain/enums.ts`) → `EventStatusType` de schema.org. */
export const SCHEMA_EVENT_STATUS = {
  scheduled: 'EventScheduled',
  cancelled: 'EventCancelled',
  postponed: 'EventPostponed',
  rescheduled: 'EventRescheduled',
  moved_online: 'EventMovedOnline',
} as const satisfies Record<EventStatus, string>;

/** `@id` de la banda: la enlazan los conciertos, las noticias y la web. */
export function bandId(site: SiteConfig): string {
  return `${site.url}#banda`;
}

/** Quita las propiedades sin valor, para no publicar campos vacíos. */
function compact<T extends Record<string, unknown>>(node: T): T {
  return Object.fromEntries(Object.entries(node).filter(([, v]) => v !== undefined)) as T;
}

function required<T>(value: Localized<T>, locale: Locale, field: string): T {
  const found = inLocale(value, locale);
  if (found === undefined) throw new Error(`Falta "${field}" de site.ts en "${locale}"`);
  return found;
}

/** URL de una página de la web (ruta interna, con su barra final). */
const page = (path: string | undefined, site: SiteConfig) =>
  path === undefined ? undefined : pageUrl(path, site.url);

/** URL de un recurso: ruta interna o URL `https:` externa (entradas, prensa, redes). */
const resource = (pathOrUrl: string | undefined, site: SiteConfig) =>
  pathOrUrl === undefined ? undefined : resourceUrl(pathOrUrl, site.url);

const oneOrMany = <T>(items: readonly T[]): T | T[] =>
  items.length === 1 ? (items[0] as T) : [...items];

function postalAddress(place: PlaceInput) {
  return compact({
    '@type': 'PostalAddress',
    streetAddress: place.streetAddress,
    postalCode: place.postalCode,
    addressLocality: place.locality,
    addressRegion: place.region,
    addressCountry: place.country,
  });
}

function place(input: PlaceInput) {
  return { '@type': 'Place', name: input.name, address: postalAddress(input) };
}

function personNode(input: PersonInput, site: SiteConfig): JsonLdNode {
  return compact({
    '@type': 'Person',
    name: input.name,
    url: page(input.path, site),
    image: resource(input.image, site),
    description: input.description,
    sameAs: input.sameAs?.length ? [...input.sameAs] : undefined,
  });
}

function creativeWork(input: CreativeWorkInput, site: SiteConfig): JsonLdNode {
  return compact({
    '@type': 'CreativeWork',
    headline: input.headline,
    url: resource(input.url, site),
    datePublished:
      input.datePublished === undefined ? undefined : toSchemaDate(input.datePublished),
    publisher: { '@type': 'Organization', name: input.publisher },
  });
}

function offer(input: OfferInput, site: SiteConfig) {
  return compact({
    '@type': 'Offer',
    name: input.name,
    price: input.price,
    priceCurrency: input.price === undefined ? undefined : (input.currency ?? 'EUR'),
    url: resource(input.url, site),
  });
}

/** La banda primero (enlazada por `@id`) y después las demás, en el orden del cartel. */
function performers(names: readonly string[], site: SiteConfig, includeBandName: boolean) {
  const own = new Set([site.name, ...site.alternateName]);
  const others = names.filter((name) => !own.has(name));
  const band = names.some((name) => own.has(name))
    ? [
        includeBandName
          ? { '@type': 'MusicGroup', '@id': bandId(site), name: site.name }
          : { '@id': bandId(site) },
      ]
    : [];
  return [...band, ...others.map((name) => ({ '@type': 'MusicGroup', name }))];
}

function buildMusicEvent(
  input: MusicEventInput,
  { site, now }: JsonLdContext,
  includeBandName: boolean,
): JsonLdNode {
  const upcoming = isUpcoming(concertStatus(input.startDate, now));
  const offers = input.offers?.length
    ? input.offers.map((o) => offer(o, site))
    : input.ticketsUrl
      ? [offer({ url: input.ticketsUrl }, site)]
      : [];
  return compact({
    '@type': 'MusicEvent',
    name: input.name,
    description: input.description,
    image: resource(input.image, site),
    url: page(input.path, site),
    startDate: toSchemaDate(input.startDate),
    doorTime: input.doorTime === undefined ? undefined : toSchemaDate(input.doorTime),
    endDate: input.endDate === undefined ? undefined : toSchemaDate(input.endDate),
    eventStatus: `${SCHEMA}${SCHEMA_EVENT_STATUS[input.eventStatus ?? 'scheduled']}`,
    eventAttendanceMode: `${SCHEMA}OfflineEventAttendanceMode`,
    location: place(input.location),
    organizer: input.organizer ? { '@type': 'Organization', name: input.organizer } : undefined,
    performer: performers(input.performers, site, includeBandName),
    offers: upcoming && input.eventStatus !== 'cancelled' && offers.length > 0 ? offers : undefined,
  });
}

export const musicEvent: JsonLdBuilder<MusicEventInput> = (input, ctx) =>
  buildMusicEvent(input, ctx, true);

export const musicGroup: JsonLdBuilder<MusicGroupInput> = (input, ctx) => {
  const { site, locale } = ctx;
  const { locality, region, country } = site.location;
  const members = input.members ?? [];
  const works = input.subjectOf ?? [];
  const events = input.events ?? [];
  return compact({
    '@type': 'MusicGroup',
    '@id': bandId(site),
    name: site.name,
    alternateName: [...site.alternateName],
    url: site.url,
    logo: absoluteUrl(site.logo, site.url),
    image: absoluteUrl(site.ogImage.path, site.url),
    description: required(site.description, locale, 'description'),
    disambiguatingDescription: required(
      site.disambiguatingDescription,
      locale,
      'disambiguatingDescription',
    ),
    genre: [...required(site.genres, locale, 'genres')],
    foundingLocation: {
      '@type': 'Place',
      name: locality,
      address: postalAddress({ name: locality, locality, region, country }),
    },
    location: { '@type': 'Place', name: locality },
    sameAs: site.social.map((profile) => resourceUrl(profile.url, site.url)),
    member: members.length > 0 ? members.map((m) => personNode(m, site)) : undefined,
    subjectOf: works.length > 0 ? oneOrMany(works.map((w) => creativeWork(w, site))) : undefined,
    event: events.length > 0 ? events.map((e) => buildMusicEvent(e, ctx, false)) : undefined,
  });
};

/** Ficha de un miembro: además, `memberOf` enlaza con la banda. */
export const person: JsonLdBuilder<PersonInput> = (input, { site }) => ({
  ...personNode(input, site),
  memberOf: { '@id': bandId(site) },
});

export const webSite: JsonLdBuilder<WebSiteInput> = (_input, { site, locale }) => ({
  '@type': 'WebSite',
  '@id': `${site.url}#web`,
  name: site.name,
  alternateName: [...site.alternateName],
  url: site.url,
  inLanguage: locale,
  publisher: { '@id': bandId(site) },
});

export const newsArticle: JsonLdBuilder<NewsArticleInput> = (input, { site, locale }) => {
  const band = { '@type': 'MusicGroup', '@id': bandId(site), name: site.name, url: site.url };
  const url = pageUrl(input.path, site.url);
  return compact({
    '@type': 'NewsArticle',
    headline: input.headline,
    description: input.description,
    url,
    mainEntityOfPage: url,
    image: input.images?.length ? input.images.map((i) => resourceUrl(i, site.url)) : undefined,
    datePublished: toSchemaDate(input.datePublished),
    dateModified: input.dateModified === undefined ? undefined : toSchemaDate(input.dateModified),
    inLanguage: locale,
    author: band,
    publisher: band,
  });
};

export const breadcrumbList: JsonLdBuilder<BreadcrumbListInput> = ({ items }, { site }) => {
  if (items.length === 0) throw new Error('Una BreadcrumbList necesita al menos un elemento');
  return {
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: item.name,
      item: pageUrl(item.path, site.url),
    })),
  };
};
