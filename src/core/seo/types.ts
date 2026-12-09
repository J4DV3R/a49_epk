import type { Locale } from '@core/i18n/locales';

/** Nodo JSON-LD (schema.org). */
export type JsonLdNode = { '@type': string } & Record<string, unknown>;

export interface SeoImage {
  /** Ruta dentro de la web o URL absoluta. */
  src: string;
  alt: string;
  width: number;
  height: number;
}

/**
 * Entrada del head de una página: el contrato entre las páginas, el `BaseLayout` y `<Seo>`.
 * Los textos llegan ya en el idioma de la página. Las URL completas se componen con `site.url`.
 */
export interface SeoInput {
  title: string;
  description: string;
  locale: Locale;
  /** Ruta de la página dentro de la web, por ejemplo `/` o `/conciertos/`. */
  path: string;
  /**
   * Ruta de la misma página en cada idioma en que existe (`routeAlternates()` de
   * `@core/i18n/routes`). `hreflang` solo se publica si existe en más de un idioma.
   */
  alternates?: Partial<Record<Locale, string>>;
  /** Imagen OG; por defecto, la de la web (`site.ogImage`). */
  image?: SeoImage;
  type?: 'website' | 'article' | 'profile';
  noindex?: boolean;
  jsonld?: readonly JsonLdNode[];
}
