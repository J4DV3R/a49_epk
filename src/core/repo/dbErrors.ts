import { BadRequestError, ConflictError } from '../http/errors';

/** Código SQLSTATE de un error de Postgres (también si Drizzle lo envuelve en `cause`). */
export function pgErrorCode(error: unknown): string | undefined {
  let current: unknown = error;
  for (let depth = 0; depth < 5 && current && typeof current === 'object'; depth++) {
    const code = (current as { code?: unknown }).code;
    if (typeof code === 'string' && /^[0-9A-Z]{5}$/.test(code)) return code;
    current = (current as { cause?: unknown }).cause;
  }
  return undefined;
}

/**
 * Traduce las violaciones de restricciones a errores genéricos de la API:
 * - 23505 (valor único repetido, p. ej. un slug), 23503 (clave foránea: referencia que no
 *   existe o registro en uso) y 23001 (`ON DELETE RESTRICT`: registro en uso) → 409 `conflict`;
 * - 23514 (check) y 22P02 (texto que no es del tipo esperado) → 400 `bad_request`.
 * El resto se relanza tal cual.
 */
export function mapDbError(error: unknown): unknown {
  switch (pgErrorCode(error)) {
    case '23505':
    case '23503':
    case '23001':
      return new ConflictError({ cause: error });
    case '23514':
    case '22P02':
      return new BadRequestError('bad_request', { cause: error });
    default:
      return error;
  }
}
