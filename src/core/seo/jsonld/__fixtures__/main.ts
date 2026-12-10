// JSON-LD publicado en main (commit d8abd88, idéntico a producción el 2026-12-08), copiado sin
// cambios en main-d8abd88.jsonld.json. Es la referencia de paridad del Hito 1.
import mainJsonLd from './main-d8abd88.jsonld.json';
import { applyChanges } from './changes';

export { mainJsonLd };

export { MEMBER_INSTAGRAM } from './changes';

/** Lo que debe generar la web nueva: el JSON-LD de main con los cambios de `changes.ts`. */
export function expectedFromMain(): Record<string, unknown> {
  return applyChanges(mainJsonLd);
}
