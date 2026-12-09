import { assertPublishable } from './guards';

/**
 * RSS 2.0 de un listado (RF-10: noticias por idioma). Todo el texto se escapa y se comprueba
 * con las mismas reglas que el head y el JSON-LD (sin correos ni nombres prohibidos).
 */
export interface RssItem {
  title: string;
  /** URL absoluta de la página del elemento; también es su `guid`. */
  link: string;
  description?: string | undefined;
  pubDate?: Date | undefined;
}

export interface RssChannel {
  title: string;
  /** URL absoluta del listado. */
  link: string;
  /** URL absoluta del propio feed (`atom:link rel="self"`). */
  self: string;
  description: string;
  language: string;
  items: readonly RssItem[];
}

const ENTITIES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&apos;',
};

export function escapeXml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => ENTITIES[char] ?? char);
}

const tag = (name: string, value: string | undefined) =>
  value === undefined ? [] : [`<${name}>${escapeXml(value)}</${name}>`];

export function renderRss(channel: RssChannel): string {
  const items = channel.items.map((item) =>
    [
      '<item>',
      ...tag('title', item.title),
      ...tag('link', item.link),
      `<guid isPermaLink="true">${escapeXml(item.link)}</guid>`,
      ...tag('description', item.description),
      ...tag('pubDate', item.pubDate?.toUTCString()),
      '</item>',
    ].join(''),
  );
  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">',
    '<channel>',
    ...tag('title', channel.title),
    ...tag('link', channel.link),
    `<atom:link href="${escapeXml(channel.self)}" rel="self" type="application/rss+xml"/>`,
    ...tag('description', channel.description),
    ...tag('language', channel.language),
    ...items,
    '</channel>',
    '</rss>',
    '',
  ].join('\n');
  assertPublishable(xml, 'El RSS');
  return xml;
}
