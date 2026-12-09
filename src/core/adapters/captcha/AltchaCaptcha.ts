import { createHmac } from 'node:crypto';
import { createChallenge, randomInt, verifySolution, type Challenge } from 'altcha-lib';
import { deriveKey } from 'altcha-lib/algorithms/pbkdf2';
import { z } from 'astro/zod';
import type { CaptchaAdapter, ReplayStore } from './types';

/**
 * ALTCHA (protocolo v2 de `altcha-lib`): el servidor firma un reto con HMAC, el navegador lo
 * resuelve (prueba de trabajo) y el servidor comprueba firma, caducidad y solución. Cada reto
 * vale una sola vez: su `nonce` (firmado) se guarda en el `ReplayStore` hasta que caduca.
 * No hay cookies ni llamadas a terceros.
 */
export interface AltchaOptions {
  /** `ALTCHA_HMAC_KEY`. */
  hmacKey: string;
  replay: ReplayStore;
  /** Validez del reto. Por defecto, 10 minutos. */
  ttlSeconds?: number;
  /** Iteraciones de PBKDF2 por intento. */
  cost?: number;
  /** Rango del contador secreto (dificultad: intentos que hace el navegador). */
  counter?: readonly [min: number, max: number];
  now?: () => Date;
}

const ALGORITHM = 'PBKDF2/SHA-256';

const payloadSchema = z.object({
  challenge: z.object({
    parameters: z.looseObject({
      algorithm: z.literal(ALGORITHM),
      nonce: z.string().regex(/^[0-9a-f]+$/),
      salt: z.string(),
      cost: z.number().int().positive(),
      keyLength: z.number().int().positive(),
      keyPrefix: z.string(),
      expiresAt: z.number().positive(),
    }),
    signature: z.string(),
  }),
  solution: z.object({
    counter: z.number().int().nonnegative(),
    derivedKey: z.string(),
    time: z.number().optional(),
  }),
});

function decodePayload(payload: string): unknown {
  try {
    return JSON.parse(Buffer.from(payload, 'base64').toString('utf8')) as unknown;
  } catch {
    return null;
  }
}

export class AltchaCaptcha implements CaptchaAdapter {
  readonly #hmacKey: string;
  readonly #keySignatureKey: string;
  readonly #replay: ReplayStore;
  readonly #ttlSeconds: number;
  readonly #cost: number;
  readonly #counter: readonly [number, number];
  readonly #now: () => Date;

  constructor({
    hmacKey,
    replay,
    ttlSeconds = 600,
    cost = 5_000,
    counter = [5_000, 10_000],
    now = () => new Date(),
  }: AltchaOptions) {
    if (!hmacKey) throw new Error('ALTCHA necesita una clave HMAC.');
    this.#hmacKey = hmacKey;
    // Segunda clave, derivada, para firmar la clave esperada y verificar sin repetir el trabajo.
    this.#keySignatureKey = createHmac('sha256', hmacKey)
      .update('altcha-key-signature')
      .digest('hex');
    this.#replay = replay;
    this.#ttlSeconds = ttlSeconds;
    this.#cost = cost;
    this.#counter = counter;
    this.#now = now;
  }

  async createChallenge(): Promise<Challenge> {
    const [min, max] = this.#counter;
    return createChallenge({
      algorithm: ALGORITHM,
      cost: this.#cost,
      counter: randomInt(max, min),
      deriveKey,
      expiresAt: new Date(this.#now().getTime() + this.#ttlSeconds * 1000),
      hmacSignatureSecret: this.#hmacKey,
      hmacKeySignatureSecret: this.#keySignatureKey,
    });
  }

  async verify(payload: string): Promise<boolean> {
    const parsed = payloadSchema.safeParse(decodePayload(payload));
    if (!parsed.success) return false;
    const { challenge, solution } = parsed.data;

    // La caducidad va firmada; se comprueba también con el reloj inyectable.
    const expiresAt = new Date(challenge.parameters.expiresAt * 1000);
    if (expiresAt.getTime() <= this.#now().getTime()) return false;

    const result = await verifySolution({
      challenge: challenge as Challenge,
      solution,
      deriveKey,
      hmacSignatureSecret: this.#hmacKey,
      hmacKeySignatureSecret: this.#keySignatureKey,
    });
    if (!result.verified) return false;

    // Solo después de verificar: un payload falso no puede llenar el registro.
    return this.#replay.markUsed(challenge.parameters.nonce, expiresAt);
  }
}
