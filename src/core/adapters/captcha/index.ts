import { ALTCHA_HMAC_KEY } from 'astro:env/server';
import { getDb, isDatabaseConfigured } from '../../db';
import { AltchaCaptcha } from './AltchaCaptcha';
import { DbReplayStore, MemoryReplayStore } from './replay';
import type { CaptchaAdapter } from './types';

export type { CaptchaAdapter, CaptchaVerifier, ReplayStore } from './types';
export { AltchaCaptcha } from './AltchaCaptcha';
export { DbReplayStore, MemoryReplayStore } from './replay';

let override: CaptchaAdapter | undefined;
let instance: CaptchaAdapter | undefined;

/**
 * Captcha del servidor, creado en el primer uso. Sin `ALTCHA_HMAC_KEY` devuelve `null` y los
 * endpoints que lo necesitan responden 503. Los retos usados se guardan en `altcha_used`; sin
 * base de datos (solo en desarrollo), en memoria.
 */
export function getCaptcha(): CaptchaAdapter | null {
  if (override) return override;
  if (!instance && ALTCHA_HMAC_KEY) {
    const replay = isDatabaseConfigured() ? new DbReplayStore(getDb) : new MemoryReplayStore();
    if (!isDatabaseConfigured()) {
      console.warn('[captcha] sin DATABASE_URL: el anti-replay de ALTCHA es solo en memoria');
    }
    instance = new AltchaCaptcha({ hmacKey: ALTCHA_HMAC_KEY, replay });
  }
  return instance ?? null;
}

/** Sustituye el captcha (pruebas). `undefined` lo restablece. */
export function setCaptcha(adapter: CaptchaAdapter | undefined): void {
  override = adapter;
}
