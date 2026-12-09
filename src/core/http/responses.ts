import { z } from 'astro/zod';
import { HttpError, ValidationError } from './errors';

/** Cabeceras de todas las respuestas de la API: nada se guarda en cachés intermedias. */
export const API_HEADERS: Readonly<Record<string, string>> = {
  'Cache-Control': 'no-store',
};

/** Respuesta JSON de la API. */
export function json(data: unknown, init: ResponseInit = {}): Response {
  const headers = new Headers(init.headers);
  headers.set('Content-Type', 'application/json; charset=utf-8');
  for (const [name, value] of Object.entries(API_HEADERS)) {
    if (!headers.has(name)) headers.set(name, value);
  }
  return new Response(JSON.stringify(data), { ...init, headers });
}

export function noContent(init: ResponseInit = {}): Response {
  const headers = new Headers(init.headers);
  for (const [name, value] of Object.entries(API_HEADERS)) {
    if (!headers.has(name)) headers.set(name, value);
  }
  return new Response(null, { ...init, status: 204, headers });
}

/** Rutas de los campos con error, sin mensajes ni valores. */
export function issuePaths(error: z.ZodError): string[] {
  return [...new Set(error.issues.map((issue) => issue.path.map(String).join('.') || '(root)'))];
}

export type ErrorLogger = (message: string, error: unknown) => void;

const defaultLogger: ErrorLogger = (message, error) => console.error(message, error);

/**
 * Traduce cualquier error a una respuesta genérica. Solo los `HttpError` (y la validación de
 * Zod) eligen su estado; el resto es un 500 sin detalles, y el error real va al log.
 */
export function errorResponse(error: unknown, log: ErrorLogger = defaultLogger): Response {
  if (error instanceof z.ZodError) {
    return errorResponse(new ValidationError(issuePaths(error), { cause: error }), log);
  }
  if (error instanceof HttpError) {
    const body: Record<string, unknown> = { error: error.code };
    if (error instanceof ValidationError) body.fields = error.fields;
    if (error.status >= 500) log(`[api] ${error.code}`, error.cause ?? error);
    return json(body, { status: error.status, headers: error.headers });
  }
  log('[api] error inesperado', error);
  return json({ error: 'internal' }, { status: 500 });
}
