/**
 * Única fuente de la dirección del botón "Ver correo" (ADR-0004): nunca vive en `site.ts`
 * ni se escribe literal en el HTML o el JSON-LD.
 */
export function contactEmail(): string {
  return ['a49rockband', 'gmail.com'].join('@');
}
