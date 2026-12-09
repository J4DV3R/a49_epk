import { getMailAdapter } from '@core/adapters/mail';
import { auditStep, requireAuth, requireRole } from '@core/auth';
import { getDb } from '@core/db';
import { pipeline } from '@core/http/pipeline';
import { API_HEADERS } from '@core/http/responses';
import { recordAudit } from '@core/http/steps/audit';
import { NewsletterService } from '@modules/newsletter/service';

export const prerender = false;

/** Exportación CSV segura de suscriptores desde el panel (solo admin). */
export const GET = pipeline(
  requireAuth(),
  requireRole('export', 'subscribers'),
  auditStep(),
)(async (ctx) => {
  const service = new NewsletterService(getDb(), getMailAdapter());
  const csv = await service.exportSubscribersCsv();

  recordAudit(ctx, {
    action: 'subscribers.exported',
    entity: 'subscribers',
    entity_id: null,
  });

  return new Response(csv, {
    status: 200,
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': 'attachment; filename="suscriptores-a49.csv"',
      ...API_HEADERS,
    },
  });
});
