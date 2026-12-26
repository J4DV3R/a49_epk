import type { Localized } from '@core/content/localized';

/**
 * Datos de la banda: única fuente para el head, el JSON-LD y la configuración de Astro.
 * Cada valor está en docs/fuentes.md §1. El correo NO va aquí: nunca aparece en el HTML
 * ni en el JSON-LD (lo compone el cliente con "Ver correo").
 * Nunca "A-49 Sevilla" (es la autovía): la desambiguación va en `alternateName`.
 */

export interface SocialProfile {
  network: 'instagram' | 'tiktok' | 'linktree';
  /**
   * Nombre de la red tal como se muestra. Es un nombre propio y no se traduce (ADR-0004): así la
   * página en inglés no depende de un texto de la banda (ADR-0003 §5).
   */
  label: string;
  handle: string;
  url: string;
}

export interface SiteConfig {
  /** URL canónica, con barra final. Si cambia (dominio propio), solo se cambia aquí. */
  url: string;
  name: string;
  alternateName: readonly string[];
  title: Localized<string>;
  description: Localized<string>;
  disambiguatingDescription: Localized<string>;
  genres: Localized<readonly string[]>;
  location: { locality: string; region: string; country: string };
  social: readonly SocialProfile[];
  logo: string;
  ogImage: { path: string; width: number; height: number; alt: Localized<string> };
}

export const site = {
  url: 'https://whatthea49.vercel.app/',
  name: 'A-49',
  alternateName: ['A49', 'what.the.a49'],
  title: { es: 'A-49 · Rock alternativo, flamenco y funk desde Sevilla' },
  description: {
    es: 'A-49 es una banda de Sevilla formada por seis músicos. Rock alternativo, flamenco y funk.',
  },
  disambiguatingDescription: {
    es: 'Banda española de rock alternativo, flamenco y funk de Sevilla, formada por seis músicos (Marina, Javi, Carlos, Jesús, Guille y Nico). En redes: @what.the.a49.',
  },
  genres: { es: ['Rock alternativo', 'Flamenco', 'Funk'] },
  location: { locality: 'Sevilla', region: 'Andalucía', country: 'ES' },
  social: [
    {
      network: 'instagram',
      label: 'Instagram',
      handle: '@what.the.a49',
      url: 'https://www.instagram.com/what.the.a49/',
    },
    {
      network: 'tiktok',
      label: 'TikTok',
      handle: '@what.the.a49',
      url: 'https://www.tiktok.com/@what.the.a49',
    },
    {
      network: 'linktree',
      label: 'Linktree',
      handle: 'linktr.ee/what.the.a49',
      url: 'https://linktr.ee/what.the.a49',
    },
  ],
  /** Logo y imagen para compartir: se generan desde la biblioteca (`core/content/brand.ts`). */
  logo: '/og/logo.jpg',
  ogImage: {
    path: '/og/web.jpg',
    width: 1200,
    height: 630,
    alt: { es: 'A-49, rock alternativo, flamenco y funk desde Sevilla' },
  },
} as const satisfies SiteConfig;
