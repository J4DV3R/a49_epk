/**
 * Slugs de URL: minúsculas sin tildes, números y guiones (`sala-malandar`).
 * Los slugs de las semillas se escriben a mano; esto sirve para proponerlos desde el panel.
 */

export const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function isSlug(value: unknown): value is string {
  return typeof value === 'string' && SLUG_PATTERN.test(value);
}

/** Slug de un texto: `"Jesús"` → `jesus`, `"Sala Malandar"` → `sala-malandar`. */
export function slugify(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{M}+/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/** Slug libre a partir de una base: `base`, `base-2`, `base-3`… según los ya usados. */
export function uniqueSlug(base: string, taken: Iterable<string>): string {
  const root = slugify(base);
  if (!root) throw new Error(`"${base}" no produce un slug`);
  const used = new Set(taken);
  if (!used.has(root)) return root;
  let n = 2;
  while (used.has(`${root}-${n}`)) n += 1;
  return `${root}-${n}`;
}
