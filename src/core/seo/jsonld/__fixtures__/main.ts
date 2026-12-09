// JSON-LD publicado en main (commit d8abd88, idéntico a producción el 2026-12-08), copiado sin
// cambios en main-d8abd88.jsonld.json. Es la referencia de paridad del Hito 1.
import mainJsonLd from './main-d8abd88.jsonld.json';

export { mainJsonLd };

/**
 * Lo que debe generar la web nueva: el JSON-LD de main con el único cambio del ADR 0002 §5,
 * `startDate` con la fecha sola, porque la hora que llevaba era la de puertas (ya en `doorTime`).
 */
export function expectedFromMain(): typeof mainJsonLd {
  const expected = structuredClone(mainJsonLd);
  for (const event of expected.event) event.startDate = event.startDate.slice(0, 10);
  return expected;
}
