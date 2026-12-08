/**
 * Comprobaciones de lo que nunca se publica en el head ni en el JSON-LD:
 * - una dirección de correo (la de la banda contiene "a49rockband", que es el usuario de la otra
 *   banda A-49; solo se muestra con "Ver correo", compuesta en el cliente);
 * - "A-49 Sevilla", que es el nombre de una autovía.
 */
const EMAIL = /[\w.%+-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}/i;
const FORBIDDEN_NAME = /A-?49\s+Sevilla/i;

export function publishingProblem(text: string): string | undefined {
  if (EMAIL.test(text)) return 'contiene una dirección de correo';
  if (FORBIDDEN_NAME.test(text)) return 'contiene "A-49 Sevilla" (es una autovía)';
  return undefined;
}

/** Falla si el texto lleva algo que nunca debe publicarse. */
export function assertPublishable(text: string, where: string): void {
  const problem = publishingProblem(text);
  if (problem) throw new Error(`${where} ${problem}`);
}
