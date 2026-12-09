import { createHash } from 'node:crypto';
import { hash as argon2Hash, verify as argon2Verify } from '@node-rs/argon2';
import { BadRequestError } from '@core/http/errors';

/**
 * Contraseñas seguras (WP4, RNF-06):
 * - Argon2id (algorithm = 2) con parámetros recomendados por OWASP (19 MiB, t=2, p=1).
 * - Mínimo 12 caracteres, máximo 128, sin caracteres de control ni solo espacios.
 * - Comprobación por k-anonimato contra Have I Been Pwned (solo envía los 5 primeros hex de SHA-1).
 */
export const MIN_PASSWORD_LENGTH = 12;
export const MAX_PASSWORD_LENGTH = 128;

const ARGON2_OPTIONS = {
  algorithm: 2,
  memoryCost: 19_456,
  timeCost: 2,
  parallelism: 1,
} as const;

export type PasswordPolicyError = 'too_short' | 'too_long' | 'blank' | 'control_chars';

export function validatePasswordPolicy(
  password: string,
): { ok: true } | { ok: false; reason: PasswordPolicyError } {
  if (typeof password !== 'string' || password.trim().length === 0) {
    return { ok: false, reason: 'blank' };
  }
  if ([...password].some((ch) => ch.charCodeAt(0) < 0x20 || ch.charCodeAt(0) === 0x7f)) {
    return { ok: false, reason: 'control_chars' };
  }
  const length = [...password].length;
  if (length < MIN_PASSWORD_LENGTH) return { ok: false, reason: 'too_short' };
  if (length > MAX_PASSWORD_LENGTH) return { ok: false, reason: 'too_long' };
  return { ok: true };
}

export async function hashPassword(password: string): Promise<string> {
  return argon2Hash(password, ARGON2_OPTIONS);
}

export async function verifyPassword(storedHash: string, password: string): Promise<boolean> {
  if (!storedHash || !password) return false;
  try {
    return await argon2Verify(storedHash, password);
  } catch {
    return false;
  }
}

let dummyHashPromise: Promise<string> | undefined;

/** Verificación ficticia para igualar tiempos cuando el correo no existe en login. */
export async function verifyDummyPassword(password: string): Promise<void> {
  dummyHashPromise ??= hashPassword('a49-dummy-constant-time-sentinel-2026');
  const dummy = await dummyHashPromise;
  await verifyPassword(dummy, password);
}

export interface CompromisedCheckOptions {
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
  /** Si falla la red o hay timeout, permite seguir avisando en el log (por defecto `true`). */
  failOpen?: boolean;
  log?: (message: string, error?: unknown) => void;
}

const HIBP_RANGE_URL = 'https://api.pwnedpasswords.com/range/';

/**
 * Consulta la API de rangos k-anónimos de Have I Been Pwned enviando únicamente los primeros
 * 5 caracteres hexadecimales del SHA-1 de la contraseña.
 */
export async function isCompromisedPassword(
  password: string,
  {
    fetchImpl = fetch,
    timeoutMs = 2_500,
    failOpen = true,
    log = (message, error) => console.warn(message, error),
  }: CompromisedCheckOptions = {},
): Promise<boolean> {
  const sha1 = createHash('sha1').update(password, 'utf8').digest('hex').toUpperCase();
  const prefix = sha1.slice(0, 5);
  const suffix = sha1.slice(5);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetchImpl(`${HIBP_RANGE_URL}${prefix}`, {
      headers: {
        'Add-Padding': 'true',
        'User-Agent': 'a49-web-auth/1.0',
      },
      signal: controller.signal,
    });
    if (!response.ok) {
      if (failOpen) {
        log(`[auth] k-anonimato respondió ${response.status}; se omite comprobación`);
        return false;
      }
      throw new Error(`HIBP range error: ${response.status}`);
    }
    const body = await response.text();
    for (const line of body.split(/\r?\n/)) {
      const colon = line.indexOf(':');
      if (colon === -1) continue;
      const candidate = line.slice(0, colon).trim().toUpperCase();
      if (candidate !== suffix) continue;
      const count = Number.parseInt(line.slice(colon + 1).trim(), 10);
      return Number.isFinite(count) && count > 0;
    }
    return false;
  } catch (error) {
    if (failOpen) {
      log('[auth] sin acceso a comprobación k-anónima de contraseñas', error);
      return false;
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

export interface PasswordValidationOptions extends CompromisedCheckOptions {
  /** Desactivable en pruebas unitarias sin mock de red; en producción siempre `true`. */
  checkPwned?: boolean;
}

/** Exige política mínima + no figurar en filtraciones conocidas (k-anonimato). */
export async function assertStrongPassword(
  password: string,
  { checkPwned = true, ...hibpOptions }: PasswordValidationOptions = {},
): Promise<void> {
  const policy = validatePasswordPolicy(password);
  if (!policy.ok) throw new BadRequestError('weak_password');
  if (checkPwned && (await isCompromisedPassword(password, hibpOptions))) {
    throw new BadRequestError('compromised_password');
  }
}
