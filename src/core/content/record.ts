/**
 * Forma común de un registro de contenido, venga de las semillas o de la base de datos, antes
 * de validarlo con el esquema del módulo. Así los dos orígenes dan a las páginas exactamente lo
 * mismo (`parity.test.ts`):
 * - un valor `null` es un valor que no existe: la base de datos devuelve `null` en cada columna
 *   vacía, mientras que una semilla simplemente no escribe el campo;
 * - `created_at` y `updated_at` los pone la base de datos y no son contenido: la web no los usa
 *   y las semillas no los llevan.
 */
const MANAGED_COLUMNS: ReadonlySet<string> = new Set(['created_at', 'updated_at']);

export function toContentRecord(row: unknown): unknown {
  if (typeof row !== 'object' || row === null || Array.isArray(row) || row instanceof Date) {
    return row;
  }
  return Object.fromEntries(
    Object.entries(row).filter(([key, value]) => value !== null && !MANAGED_COLUMNS.has(key)),
  );
}
