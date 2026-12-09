import type { APIContext, APIRoute } from 'astro';
import { BadRequestError, PayloadTooLargeError, UnsupportedMediaTypeError } from './errors';
import { errorResponse, withApiHeaders, type ErrorLogger } from './responses';

/**
 * Pipeline HTTP (Chain of Responsibility, diseño 4.4). Cada endpoint compone sus pasos:
 *
 *     export const POST = pipeline(rateLimit(…), altcha(…), input)(async (ctx) => { … });
 *
 * Orden habitual: rateLimit → altcha → validate → auth → rbac → csrf → audit → handler.
 * Un paso puede responder sin llamar a `next()` (cortocircuito) o lanzar un `HttpError`;
 * cualquier error acaba en una respuesta genérica (`errorResponse`).
 */

/** Datos de la petición que necesita el pipeline (en Astro, salen del `APIContext`). */
export interface PipelineInput {
  request: Request;
  url?: URL;
  clientAddress?: string;
  /** Contexto de Astro, para lo que el pipeline no cubre (p. ej., cookies de sesión en WP4). */
  astro?: APIContext;
  now?: Date;
}

export interface PipelineContext {
  readonly request: Request;
  readonly url: URL;
  readonly method: string;
  /** IP del cliente tal como la da la plataforma; solo se usa con hash (`ipHash`). */
  readonly clientAddress: string;
  readonly astro: APIContext | undefined;
  /** Instante de la petición: el mismo para todos los pasos. */
  readonly now: Date;
  /** Cuerpo (JSON o formulario) leído una sola vez. */
  body(): Promise<unknown>;
  /** Datos que unos pasos dejan a otros; se accede con `slot()`. */
  readonly state: Map<symbol, unknown>;
}

export type Next = () => Promise<Response>;
export type Step = (ctx: PipelineContext, next: Next) => Promise<Response>;
export type Handler = (ctx: PipelineContext) => Response | Promise<Response>;

/** Hueco tipado en `ctx.state` (p. ej., los datos validados o la cuenta autenticada). */
export interface Slot<T> {
  readonly name: string;
  set(ctx: PipelineContext, value: T): void;
  /** El valor, o un error si el paso que lo rellena no está antes en la cadena. */
  get(ctx: PipelineContext): T;
  peek(ctx: PipelineContext): T | undefined;
}

export function slot<T>(name: string): Slot<T> {
  const key = Symbol(name);
  return {
    name,
    set: (ctx, value) => void ctx.state.set(key, value),
    get: (ctx) => {
      if (!ctx.state.has(key)) {
        throw new Error(`Falta "${name}" en el pipeline: añade su paso antes del handler.`);
      }
      return ctx.state.get(key) as T;
    },
    peek: (ctx) => ctx.state.get(key) as T | undefined,
  };
}

export interface PipelineOptions {
  /** Tamaño máximo del cuerpo. Por defecto 1 MiB; la subida de media lo amplía. */
  maxBodyBytes?: number;
  log?: ErrorLogger;
}

export const DEFAULT_MAX_BODY_BYTES = 1024 * 1024;

function readClientAddress(astro: APIContext): string {
  try {
    return astro.clientAddress;
  } catch {
    return 'unknown';
  }
}

/**
 * Lee el cuerpo con un tope de bytes: corta con 413 en cuanto lo supera, también sin
 * Content-Length (streaming) y antes de interpretar formularios, para no cargar en memoria un
 * cuerpo enorme.
 */
async function readLimited(request: Request, maxBytes: number): Promise<Uint8Array<ArrayBuffer>> {
  if (!request.body) return new Uint8Array();
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel().catch(() => undefined);
      throw new PayloadTooLargeError();
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
}

async function parseBody(request: Request, maxBytes: number): Promise<unknown> {
  const declared = Number(request.headers.get('content-length') ?? '0');
  if (declared > maxBytes) throw new PayloadTooLargeError();

  const contentType = request.headers.get('content-type') ?? '';
  const type = contentType.split(';')[0]?.trim().toLowerCase() ?? '';
  const bytes = await readLimited(request, maxBytes);

  if (type === 'multipart/form-data' || type === 'application/x-www-form-urlencoded') {
    const form = await new Response(bytes, { headers: { 'content-type': contentType } })
      .formData()
      .catch((cause: unknown) => {
        throw new BadRequestError('bad_request', { cause });
      });
    const data: Record<string, FormDataEntryValue | FormDataEntryValue[]> = {};
    for (const [key, value] of form) {
      const previous = data[key];
      if (previous === undefined) data[key] = value;
      else data[key] = Array.isArray(previous) ? [...previous, value] : [previous, value];
    }
    return data;
  }

  if (bytes.byteLength === 0) return undefined;
  if (type !== 'application/json') throw new UnsupportedMediaTypeError();
  try {
    return JSON.parse(new TextDecoder().decode(bytes)) as unknown;
  } catch (cause) {
    throw new BadRequestError('bad_request', { cause });
  }
}

export function createContext(
  input: PipelineInput,
  { maxBodyBytes = DEFAULT_MAX_BODY_BYTES }: PipelineOptions = {},
): PipelineContext {
  const { request, astro } = input;
  let body: Promise<unknown> | undefined;
  return {
    request,
    url: input.url ?? astro?.url ?? new URL(request.url),
    method: request.method.toUpperCase(),
    clientAddress: input.clientAddress ?? (astro ? readClientAddress(astro) : 'unknown'),
    astro,
    now: input.now ?? new Date(),
    body: () => (body ??= parseBody(request, maxBodyBytes)),
    state: new Map(),
  };
}

/** Ejecuta la cadena: cada paso decide si sigue (`next()`) o responde. */
export function runChain(
  ctx: PipelineContext,
  steps: readonly Step[],
  handler: Handler,
): Promise<Response> {
  const dispatch = async (index: number): Promise<Response> => {
    const step = steps[index];
    if (!step) return handler(ctx);
    let called = false;
    return step(ctx, () => {
      if (called) throw new Error('Un paso del pipeline llamó a next() dos veces.');
      called = true;
      return dispatch(index + 1);
    });
  };
  return dispatch(0);
}

/** Ejecuta pasos + handler y convierte cualquier error en una respuesta genérica. */
export async function handle(
  input: PipelineInput,
  steps: readonly Step[],
  handler: Handler,
  options: PipelineOptions = {},
): Promise<Response> {
  const ctx = createContext(input, options);
  try {
    return withApiHeaders(await runChain(ctx, steps, handler));
  } catch (error) {
    return errorResponse(error, options.log);
  }
}

/** Pipeline con opciones (p. ej., `createPipeline({ maxBodyBytes: 5_000_000 })`). */
export function createPipeline(options: PipelineOptions = {}) {
  return (...steps: Step[]) =>
    (handler: Handler): APIRoute =>
    (astro) =>
      handle({ request: astro.request, astro }, steps, handler, options);
}

/** Pipeline con las opciones por defecto. */
export const pipeline = createPipeline();
