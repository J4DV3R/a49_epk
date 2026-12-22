import { ValidationError } from '@core/http/errors';
import { publishingProblem } from '@core/seo/guards';

/** Rutas de los textos que no se pueden publicar dentro de un registro (`description.es`). */
function unpublishablePaths(value: unknown, path: readonly string[] = []): string[] {
  if (typeof value === 'string') return publishingProblem(value) ? [path.join('.')] : [];
  if (typeof value !== 'object' || value === null) return [];
  return Object.entries(value).flatMap(([key, child]) => unpublishablePaths(child, [...path, key]));
}

/**
 * Comprueba al guardar lo mismo que comprueba la web al generarse (`seo/guards.ts`): un correo,
 * "a49rockband" o "A-49 Sevilla" en un texto harían fallar la publicación entera, así que se
 * rechazan aquí señalando el campo (400 `unpublishable`).
 */
export function assertPublishableFields(data: unknown): void {
  const fields = unpublishablePaths(data);
  if (fields.length > 0) throw new ValidationError(fields, { code: 'unpublishable' });
}
