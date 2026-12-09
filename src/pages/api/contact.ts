import { getMailAdapter } from '@core/adapters/mail';
import { getMailAddresses } from '@core/adapters/mail/config';
import { honeypotAndAltcha, limitByIp, requireMailCapability } from '@core/http/defaults';
import { ServiceUnavailableError } from '@core/http/errors';
import { pipeline } from '@core/http/pipeline';
import { json } from '@core/http/responses';
import { csrf } from '@core/http/steps/csrf';
import { validate } from '@core/http/steps/validate';
import { contactFormSchema } from '@modules/contact/schema';

export const prerender = false;

const input = validate(contactFormSchema);

/**
 * Envío del formulario público de contacto (RF-32, RNF-08).
 * No guarda ningún dato en la base de datos: reenvía por correo con `Reply-To`.
 */
export const POST = pipeline(
  requireMailCapability(),
  limitByIp('contact', 5, 600),
  csrf({ token: false }),
  input,
  honeypotAndAltcha((ctx) => Boolean(input.get(ctx).website?.trim())),
)(async (ctx) => {
  const addresses = getMailAddresses();
  if (!addresses) throw new ServiceUnavailableError();

  const data = input.get(ctx);
  const subjectSuffix = data.subject ? ` — ${data.subject}` : '';
  const text = [
    `Nombre: ${data.name}`,
    `Correo: ${data.email}`,
    ...(data.subject ? [`Asunto: ${data.subject}`] : []),
    '',
    data.message,
  ].join('\n');

  const result = await getMailAdapter().send({
    to: addresses.to,
    replyTo: data.email,
    subject: `[A-49 · Contacto] ${data.name}${subjectSuffix}`,
    text,
  });

  if (!result.delivered) throw new ServiceUnavailableError();
  return json({ ok: true });
});
