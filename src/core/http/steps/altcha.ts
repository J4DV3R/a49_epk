import type { CaptchaVerifier } from '../../adapters/captcha/types';
import { BadRequestError, ServiceUnavailableError } from '../errors';
import type { Step } from '../pipeline';

export interface AltchaStepOptions {
  /** Campo del cuerpo con el payload del widget (por defecto `altcha`, el del widget). */
  field?: string;
}

/**
 * Antispam sin cookies (RNF-08): exige un payload de ALTCHA válido, no caducado y no usado
 * antes. Sin captcha configurado (`ALTCHA_HMAC_KEY`) el formulario no está disponible: 503.
 */
export function altcha(
  verifier: CaptchaVerifier | null | (() => CaptchaVerifier | null),
  { field = 'altcha' }: AltchaStepOptions = {},
): Step {
  return async (ctx, next) => {
    const captcha = typeof verifier === 'function' ? verifier() : verifier;
    if (!captcha) throw new ServiceUnavailableError();
    const body = await ctx.body();
    const payload =
      body && typeof body === 'object' ? (body as Record<string, unknown>)[field] : undefined;
    if (typeof payload !== 'string' || payload === '') {
      throw new BadRequestError('captcha_failed');
    }
    if (!(await captcha.verify(payload))) throw new BadRequestError('captcha_failed');
    return next();
  };
}
