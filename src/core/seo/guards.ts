/**
 * Comprobaciones de lo que nunca se publica en el head ni en el JSON-LD:
 * - una dirección de correo (la de la banda solo se muestra con "Ver correo", compuesta en el
 *   cliente);
 * - "a49rockband": es el usuario de la otra banda A-49 (va en el correo y nunca en `sameAs`);
 * - "A-49 Sevilla", que es el nombre de una autovía, escrito con cualquier guion (también los
 *   Unicode: ‐ ‑ ‒ – — −), con espacio ("A 49 Sevilla") o junto ("A49 Sevilla").
 */
const EMAIL = /[\w.%+-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}/i;

/** Guiones y signos menos que se leen como "-": ASCII, U+2010 a U+2015, U+2212, U+FE63, U+FF0D. */
const DASH = '\\-\\u2010-\\u2015\\u2212\\uFE63\\uFF0D';
const SEP = `[\\s\\u00AD${DASH}]`;
const FORBIDDEN_NAME = new RegExp(`(?<![\\p{L}\\p{N}])A${SEP}*49${SEP}+Sevilla`, 'iu');
const OTHER_BAND = /a49[\s._-]*rock[\s._-]*band/i;

export function publishingProblem(text: string): string | undefined {
  // NFKC iguala las variantes de ancho completo ("Ａ－４９") con las normales.
  const normalized = text.normalize('NFKC');
  if (EMAIL.test(normalized)) return 'contiene una dirección de correo';
  if (OTHER_BAND.test(normalized)) return 'contiene "a49rockband" (es la otra banda A-49)';
  if (FORBIDDEN_NAME.test(normalized)) return 'contiene "A-49 Sevilla" (es una autovía)';
  return undefined;
}

/** Falla si el texto lleva algo que nunca debe publicarse. */
export function assertPublishable(text: string, where: string): void {
  const problem = publishingProblem(text);
  if (problem) throw new Error(`${where} ${problem}`);
}
