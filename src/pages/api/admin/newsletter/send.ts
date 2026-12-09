import { getMailAdapter } from '@core/adapters/mail';
import { auditStep, requireAuth, requireRole } from '@core/auth';
import { getDb } from '@core/db';
import { requireMailCapability } from '@core/http/defaults';
import { pipeline } from '@core/http/pipeline';
import { json } from '@core/http/responses';
import { recordAudit } from '@core/http/steps/audit';
import { csrf } from '@core/http/steps/csrf';
import { validate } from '@core/http/steps/validate';
import { sendNewsletterSchema } from '@modules/newsletter/schema';
import { NewsletterService } from '@modules/newsletter/service';

export const prerender = false;

const input = validate(sendNewsletterSchema);

/** Envío manual de aviso a suscriptores confirmados desde el panel (solo admin). */
export const POST = pipeline(
  requireAuth(),
  requireRole('send', 'newsletter'),
  csrf(),
  requireMailCapability(),
  input,
  auditStep(),
)(async (ctx) => {
  const data = input.get(ctx);
  const service = new NewsletterService(getDb(), getMailAdapter());
  const result = await service.sendAnnouncement(data, ctx.url.origin);

  recordAudit(ctx, {
    action: 'newsletter.sent',
    entity: 'newsletter',
    entity_id: null,
    diff: { sent: result.sent, skipped: result.skipped, locale: data.locale ?? 'all' },
  });

  return json({ ok: true, ...result });
});
