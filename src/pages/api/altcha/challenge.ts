import { getCaptcha } from '@core/adapters/captcha';
import { limitByIp } from '@core/http/defaults';
import { ServiceUnavailableError } from '@core/http/errors';
import { pipeline } from '@core/http/pipeline';
import { json } from '@core/http/responses';

export const prerender = false;

/**
 * Reto de ALTCHA para los formularios públicos (sin cookies). Rate limit por IP: 30 retos por
 * minuto bastan para una persona y frenan a quien intente acumular retos.
 */
export const GET = pipeline(limitByIp('altcha-challenge', 30, 60))(async () => {
  const captcha = getCaptcha();
  if (!captcha) throw new ServiceUnavailableError();
  return json(await captcha.createChallenge());
});
