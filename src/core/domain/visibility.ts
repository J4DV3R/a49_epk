import { hasLocale, type Localized } from '@core/content/localized';
import type { Locale } from '@core/i18n/locales';
import { specification, type Specification } from './specification';

/**
 * "No se enseña lo que no existe" (Specification). Un apartado o un elemento sin contenido no
 * aparece en el menú, la portada, las rutas, el sitemap ni el JSON-LD.
 *
 * - Por elemento (R-04b): publicado y con contenido en el idioma de la página. Por ejemplo, la
 *   ficha de un miembro solo existe si tiene bio.
 * - Por módulo: activo (RF-44), con las capacidades que necesite y con algún elemento visible.
 *
 * No importa nada de los adaptadores ni de `capabilities`: cada módulo pasa en su `isVisible()`
 * las capacidades que necesita ya evaluadas (por ejemplo, `capabilities.mail`).
 */

export const PUBLICATION_STATUSES = ['draft', 'published'] as const;
export type PublicationStatus = (typeof PUBLICATION_STATUSES)[number];

/** Registro con estado de publicación. Sin `status`, es un dato auxiliar (una sala) y no se filtra. */
export interface Publishable {
  status?: PublicationStatus | undefined;
}

/** Publicado, o sin estado de publicación propio. Un borrador nunca es visible. */
export const isPublished: Specification<Publishable> = specification(
  (item) => item.status === undefined || item.status === 'published',
);

/** Campo localizado opcional: si falta, el elemento no tiene ese contenido. */
export type MaybeLocalized = Localized<unknown> | undefined;

/**
 * Tiene contenido en el idioma: todos los campos exigidos tienen valor en ese idioma, sin
 * recurrir a otro (sin inglés no hay página en inglés).
 */
export function hasContentIn<T>(
  locale: Locale,
  required: (item: T) => readonly MaybeLocalized[],
): Specification<T> {
  return specification((item) =>
    required(item).every((field) => field !== undefined && hasLocale(field, locale)),
  );
}

/** Elemento visible en un idioma: publicado y con todos sus campos exigidos en ese idioma. */
export function isItemVisible<T extends Publishable>(
  locale: Locale,
  required: (item: T) => readonly MaybeLocalized[] = () => [],
): Specification<T> {
  return (isPublished as Specification<T>).and(hasContentIn(locale, required));
}

export interface ModuleVisibility<T> {
  /** Activo según `settings` (RF-44). Por defecto, sí: el registro ya filtra los desactivados. */
  enabled?: boolean;
  /** Capacidades que el módulo necesita, ya evaluadas (`capabilities.mail`…). */
  requires?: readonly boolean[];
  items: readonly T[];
  /** Qué elemento cuenta como contenido publicado. */
  item: Specification<T>;
}

/** Módulo visible: activo, con todas sus capacidades y con algún elemento visible. */
export function isModuleVisible<T>({
  enabled = true,
  requires = [],
  items,
  item,
}: ModuleVisibility<T>): boolean {
  return enabled && requires.every(Boolean) && items.some((i) => item.isSatisfiedBy(i));
}
