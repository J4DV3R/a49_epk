import { site as defaultSite, type SiteConfig } from '@core/config/site';
import { inLocale } from '@core/content/localized';
import { DEFAULT_LOCALE, LOCALE_TAGS, LOCALES, type Locale } from '@core/i18n/locales';
import { assertPublishable } from './guards';
import { jsonLdDocument, serializeJsonLd } from './jsonld/factory';
import type { JsonLdNode, SeoImage, SeoInput } from './types';
import { absoluteUrl, pagePath, resourceUrl } from './url';

/** Etiqueta del head: `<meta>` o `<link>` con sus atributos. */
export type HeadTag =
  | {
      tag: 'meta';
      attrs: { name: string; content: string } | { property: string; content: string };
    }
  | { tag: 'link'; attrs: { rel: string; href: string; hreflang?: string } };

/** Head SEO completo de una página, listo para pintar en `<Seo>`. */
export interface SeoHead {
  title: string;
  tags: readonly HeadTag[];
  /** Documento JSON-LD ya serializado y escapado, si la página lo lleva. */
  jsonld?: string;
}

const ogLocale = (locale: Locale) => LOCALE_TAGS[locale].replace('-', '_');

/**
 * Builder del head SEO (RF-41, RNF-04): title, description, canonical, Open Graph, Twitter,
 * `hreflang` y JSON-LD a partir de un único `SeoInput`. Reproduce el head de la web actual
 * (`main:index.html`); los datos de la banda y la URL canónica salen de `site.ts`.
 *
 * - La imagen por defecto es la OG de la web (`site.ogImage`).
 * - `hreflang` solo se publica entre páginas que existen, y solo si existen en más de un idioma.
 * - Una página `noindex` no lleva canonical ni `og:url`.
 */
export class SeoBuilder {
  readonly #site: SiteConfig;
  #title?: string;
  #description?: string;
  #locale: Locale = DEFAULT_LOCALE;
  #path?: string;
  #alternates: Partial<Record<Locale, string>> = {};
  #image?: SeoImage;
  #type: NonNullable<SeoInput['type']> = 'website';
  #noindex = false;
  #jsonld: JsonLdNode[] = [];

  constructor(site: SiteConfig = defaultSite) {
    this.#site = site;
  }

  /** Builder relleno con el contrato `SeoInput` de las páginas. */
  static from(input: SeoInput, site?: SiteConfig): SeoBuilder {
    const builder = new SeoBuilder(site)
      .title(input.title)
      .description(input.description)
      .locale(input.locale)
      .path(input.path)
      .alternates(input.alternates ?? {})
      .type(input.type ?? 'website')
      .noindex(input.noindex ?? false)
      .jsonld(...(input.jsonld ?? []));
    return input.image ? builder.image(input.image) : builder;
  }

  title(value: string): this {
    this.#title = value;
    return this;
  }

  description(value: string): this {
    this.#description = value;
    return this;
  }

  locale(value: Locale): this {
    this.#locale = value;
    return this;
  }

  /** Ruta de la página dentro de la web (`/`, `/conciertos/`). */
  path(value: string): this {
    this.#path = value;
    return this;
  }

  /** Ruta de la misma página en cada idioma en que existe (de `routeAlternates()`). */
  alternates(value: Partial<Record<Locale, string>>): this {
    this.#alternates = { ...value };
    return this;
  }

  image(value: SeoImage): this {
    this.#image = value;
    return this;
  }

  type(value: NonNullable<SeoInput['type']>): this {
    this.#type = value;
    return this;
  }

  noindex(value = true): this {
    this.#noindex = value;
    return this;
  }

  /** Nodos JSON-LD (de `JsonLdFactory`); se acumulan. */
  jsonld(...nodes: readonly JsonLdNode[]): this {
    this.#jsonld.push(...nodes);
    return this;
  }

  #defaultImage(): SeoImage {
    const { path, width, height, alt } = this.#site.ogImage;
    const text = inLocale(alt, this.#locale);
    if (text === undefined) throw new Error(`Falta el alt de la imagen OG en "${this.#locale}"`);
    return { src: path, alt: text, width, height };
  }

  #languages(path: string): Partial<Record<Locale, string>> {
    const alternates: Partial<Record<Locale, string>> = {};
    for (const l of LOCALES) {
      const p = this.#alternates[l];
      if (p !== undefined) alternates[l] = pagePath(p, `SEO: la alternate de "${l}"`);
    }
    const own = alternates[this.#locale];
    if (own !== undefined && own !== path) {
      throw new Error(
        `La alternate de "${this.#locale}" (${own}) no es la ruta de la página (${path})`,
      );
    }
    return { ...alternates, [this.#locale]: path };
  }

  build(): SeoHead {
    const title = this.#title?.trim();
    const description = this.#description?.trim();
    if (!title) throw new Error('SEO: falta el título');
    if (!description) throw new Error('SEO: falta la descripción');
    if (this.#path === undefined) throw new Error('SEO: falta la ruta de la página');
    // Solo rutas internas (nada de `//otro.example`), con la barra final de routes.ts.
    const path = pagePath(this.#path, 'SEO: la ruta');

    const url = (p: string) => absoluteUrl(p, this.#site.url);
    const canonical = url(path);
    const image = this.#image ?? this.#defaultImage();
    const languages = this.#languages(path);
    const versions = LOCALES.flatMap((l) => {
      const p = languages[l];
      return p === undefined ? [] : [{ locale: l, href: url(p) }];
    });
    const meta = (key: 'name' | 'property', name: string, content: string): HeadTag => ({
      tag: 'meta',
      attrs: key === 'name' ? { name, content } : { property: name, content },
    });

    const tags: HeadTag[] = [
      meta('name', 'description', description),
      meta('property', 'og:type', this.#type),
      meta('property', 'og:title', title),
      meta('property', 'og:site_name', this.#site.name),
      meta('property', 'og:description', description),
      // Una página `noindex` (404, admin, newsletter) no declara URL canónica: la 404 se sirve en
      // cualquier ruta, y `/404/` no existe como página.
      ...(this.#noindex
        ? []
        : [
            { tag: 'link', attrs: { rel: 'canonical', href: canonical } } satisfies HeadTag,
            meta('property', 'og:url', canonical),
          ]),
      meta('property', 'og:image', resourceUrl(image.src, this.#site.url)),
      meta('property', 'og:image:width', String(image.width)),
      meta('property', 'og:image:height', String(image.height)),
      meta('property', 'og:image:alt', image.alt),
      meta('property', 'og:locale', ogLocale(this.#locale)),
      ...versions
        .filter((v) => v.locale !== this.#locale)
        .map((v) => meta('property', 'og:locale:alternate', ogLocale(v.locale))),
      meta('name', 'twitter:card', 'summary_large_image'),
      meta('name', 'twitter:image:alt', image.alt),
    ];
    if (this.#noindex) tags.push(meta('name', 'robots', 'noindex'));
    if (versions.length > 1) {
      for (const { locale, href } of versions) {
        tags.push({ tag: 'link', attrs: { rel: 'alternate', hreflang: locale, href } });
      }
      const fallback = versions.find((v) => v.locale === DEFAULT_LOCALE);
      if (fallback) {
        tags.push({
          tag: 'link',
          attrs: { rel: 'alternate', hreflang: 'x-default', href: fallback.href },
        });
      }
    }

    // Nada de correos, "A-49 Sevilla" ni "a49rockband" en ninguna parte del head.
    assertPublishable(title, 'El título');
    for (const { attrs } of tags) {
      for (const value of Object.values(attrs)) assertPublishable(value, 'El head SEO');
    }
    const document = jsonLdDocument(this.#jsonld);
    return document ? { title, tags, jsonld: serializeJsonLd(document) } : { title, tags };
  }
}
