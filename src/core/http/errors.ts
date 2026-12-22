/**
 * Errores de la API con respuesta genérica (RNF-05). El cuerpo solo lleva un código estable
 * (`{ "error": "not_found" }`), nunca el detalle interno: los textos para las personas los pone
 * la interfaz a partir del código. Los errores inesperados se registran en el log y responden
 * 500 `internal`.
 */
export class HttpError extends Error {
  readonly status: number;
  readonly code: string;
  readonly headers: Readonly<Record<string, string>>;

  constructor(
    status: number,
    code: string,
    options: { cause?: unknown; headers?: Record<string, string> } = {},
  ) {
    super(code, { cause: options.cause });
    this.name = new.target.name;
    this.status = status;
    this.code = code;
    this.headers = options.headers ?? {};
  }
}

export class BadRequestError extends HttpError {
  constructor(code = 'bad_request', options?: { cause?: unknown }) {
    super(400, code, options);
  }
}

/**
 * Datos que no cumplen el esquema (`invalid`) o que no se pueden publicar (`unpublishable`).
 * `fields` lleva solo las rutas de los campos, sin mensajes.
 */
export class ValidationError extends HttpError {
  readonly fields: readonly string[];

  constructor(
    fields: readonly string[],
    options: { cause?: unknown; code?: 'invalid' | 'unpublishable' } = {},
  ) {
    super(400, options.code ?? 'invalid', options);
    this.fields = fields;
  }
}

export class UnauthorizedError extends HttpError {
  constructor() {
    super(401, 'unauthorized');
  }
}

export class ForbiddenError extends HttpError {
  constructor() {
    super(403, 'forbidden');
  }
}

export class NotFoundError extends HttpError {
  constructor() {
    super(404, 'not_found');
  }
}

export class ConflictError extends HttpError {
  constructor(options?: { cause?: unknown }) {
    super(409, 'conflict', options);
  }
}

export class PayloadTooLargeError extends HttpError {
  constructor() {
    super(413, 'payload_too_large');
  }
}

export class UnsupportedMediaTypeError extends HttpError {
  constructor() {
    super(415, 'unsupported_media_type');
  }
}

export class TooManyRequestsError extends HttpError {
  readonly retryAfterSeconds: number;

  constructor(retryAfterSeconds: number) {
    const seconds = Math.max(1, Math.ceil(retryAfterSeconds));
    super(429, 'rate_limited', { headers: { 'Retry-After': String(seconds) } });
    this.retryAfterSeconds = seconds;
  }
}

/** Falta configuración o un servicio externo no responde. */
export class ServiceUnavailableError extends HttpError {
  constructor(options?: { cause?: unknown }) {
    super(503, 'unavailable', options);
  }
}
