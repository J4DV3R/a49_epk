import { getMailAdapter } from '@core/adapters/mail';
import { getMailAddresses } from '@core/adapters/mail/config';
import { honeypotAndAltcha, limitByIp, requireMailCapability } from '@core/http/defaults';
import { ServiceUnavailableError } from '@core/http/errors';
import { pipeline } from '@core/http/pipeline';
import { json } from '@core/http/responses';
import { csrf } from '@core/http/steps/csrf';
import { validate } from '@core/http/steps/validate';
import { t } from '@core/i18n';
import { DEFAULT_LOCALE } from '@core/i18n/locales';
import { bookingFormSchema, normalizeBookingDate } from '@modules/booking/schema';

export const prerender = false;

const input = validate(bookingFormSchema);

/**
 * Solicitud pública de contratación (RF-33, RNF-08).
 * Envía el detalle a la banda (`Reply-To` del promotor) y un acuse de recibo al remitente,
 * sin persistir datos en la base de datos.
 */
export const POST = pipeline(
  requireMailCapability(),
  limitByIp('booking', 5, 600),
  csrf({ token: false }),
  input,
  honeypotAndAltcha((ctx) => Boolean(input.get(ctx).website?.trim())),
)(async (ctx) => {
  const addresses = getMailAddresses();
  if (!addresses) throw new ServiceUnavailableError();

  const data = input.get(ctx);
  const displayDate = normalizeBookingDate(data.event_date) ?? data.event_date;
  const bandText = [
    `Persona de contacto: ${data.name}`,
    `Correo: ${data.email}`,
    ...(data.organization ? [`Organización: ${data.organization}`] : []),
    `Fecha prevista: ${displayDate}`,
    `Sala / Ciudad: ${data.venue_or_city}`,
    '',
    data.details,
  ].join('\n');

  const mail = getMailAdapter();
  const bandResult = await mail.send({
    to: addresses.to,
    replyTo: data.email,
    subject: `[A-49 · Contratación] ${displayDate} · ${data.venue_or_city}`,
    text: bandText,
  });

  if (!bandResult.delivered) throw new ServiceUnavailableError();

  await mail.send({
    to: data.email,
    subject: t('booking.mail.ackSubject', DEFAULT_LOCALE),
    text: t('booking.mail.ackBody', DEFAULT_LOCALE, {
      name: data.name,
      date: displayDate,
      venue: data.venue_or_city,
    }),
  });

  return json({ ok: true });
});
