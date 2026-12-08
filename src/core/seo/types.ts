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
  /** Ruta de la misma página en cada idioma en que existe (para `hreflang`). */
  alternates?: Partial<Record<Locale, string>>;
  image?: SeoImage;
  type?: 'website' | 'article' | 'profile';
  noindex?: boolean;
  jsonld?: readonly JsonLdNode[];
}
