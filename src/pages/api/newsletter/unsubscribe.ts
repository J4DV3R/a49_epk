import { getMailAdapter } from '@core/adapters/mail';
import { getDb } from '@core/db';
import { limitByIp } from '@core/http/defaults';
import { BadRequestError } from '@core/http/errors';
import { pipeline } from '@core/http/pipeline';
import { json } from '@core/http/responses';
import { tokenInputSchema } from '@modules/newsletter/schema';
import { NewsletterService } from '@modules/newsletter/service';

export const prerender = false;

/**
 * Baja en un clic (RFC 8058) o desde el botón de `/newsletter/baja`.
 * No exige cabecera `Origin` para admitir POST directos de clientes de correo con
 * `List-Unsubscribe=One-Click`; el middleware `originCheck()` sigue bloqueando cross-site
 * desde navegadores y el token de alta entropía impide suplantaciones.
 */
export const POST = pipeline(limitByIp('newsletter-unsub', 20, 600))(async (ctx) => {
  let rawToken = ctx.url.searchParams.get('token') ?? '';
  if (!rawToken) {
    const contentType = ctx.request.headers.get('content-type') ?? '';
    if (contentType.includes('application/json')) {
      const body = (await ctx.body()) as { token?: unknown } | undefined;
      if (typeof body?.token === 'string') rawToken = body.token;
    }
  }

  const parsed = tokenInputSchema.safeParse({ token: rawToken });
  if (!parsed.success) throw new BadRequestError('invalid_token');

  const service = new NewsletterService(getDb(), getMailAdapter());
  await service.unsubscribeByToken(parsed.data.token);
  return json({ ok: true });
});
