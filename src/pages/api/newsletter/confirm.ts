import { getMailAdapter } from '@core/adapters/mail';
import { getDb } from '@core/db';
import { limitByIp } from '@core/http/defaults';
import { BadRequestError } from '@core/http/errors';
import { pipeline } from '@core/http/pipeline';
import { json } from '@core/http/responses';
import { csrf } from '@core/http/steps/csrf';
import { validate } from '@core/http/steps/validate';
import { tokenInputSchema } from '@modules/newsletter/schema';
import { NewsletterService } from '@modules/newsletter/service';

export const prerender = false;

const input = validate(tokenInputSchema);

/** Confirmación explícita por POST (R-16: los GET de correo nunca mutan estado). */
export const POST = pipeline(
  limitByIp('newsletter-confirm', 20, 600),
  csrf({ token: false }),
  input,
)(async (ctx) => {
  const { token } = input.get(ctx);
  const service = new NewsletterService(getDb(), getMailAdapter());
  const confirmed = await service.confirmSubscription(token);
  if (!confirmed) throw new BadRequestError('invalid_token');
  return json({ ok: true });
});
