import { getMailAdapter } from '@core/adapters/mail';
import { getDb } from '@core/db';
import { honeypotAndAltcha, limitByIp, requireMailCapability } from '@core/http/defaults';
import { pipeline } from '@core/http/pipeline';
import { json } from '@core/http/responses';
import { csrf } from '@core/http/steps/csrf';
import { validate } from '@core/http/steps/validate';
import { subscribeInputSchema } from '@modules/newsletter/schema';
import { NewsletterService } from '@modules/newsletter/service';

export const prerender = false;

const input = validate(subscribeInputSchema);

/**
 * Alta en la newsletter (doble opt-in, R-16, RNF-07, RNF-08).
 * Ante duplicados confirmados responde exactamente igual (`202 { ok: true }`) sin revelar
 * si la dirección ya estaba suscrita.
 */
export const POST = pipeline(
  requireMailCapability(),
  limitByIp('newsletter-subscribe', 5, 600),
  csrf({ token: false }),
  input,
  honeypotAndAltcha((ctx) => Boolean(input.get(ctx).website?.trim())),
)(async (ctx) => {
  const data = input.get(ctx);
  const service = new NewsletterService(getDb(), getMailAdapter());
  await service.requestSubscription({ email: data.email, locale: data.locale }, ctx.url.origin);
  return json({ ok: true }, { status: 202 });
});
