import { CRON_SECRET } from 'astro:env/server';
import { timingSafeEqualText } from '@core/auth/crypto';
import { getDb, type Database } from '@core/db';
import { getPublishService, type PublishResult } from '@core/events';
import { ServiceUnavailableError, UnauthorizedError } from '@core/http/errors';
import { pipeline } from '@core/http/pipeline';
import { json } from '@core/http/responses';
import { runRetentionPurges } from '@core/privacy/retention';

export const prerender = false;

export interface DailyCronDeps {
  getSecret?: () => string;
  getDb?: () => Database;
  publish?: () => Promise<PublishResult>;
  now?: () => Date;
}

export function createDailyCronHandler(deps: DailyCronDeps = {}) {
  const readSecret = deps.getSecret ?? (() => CRON_SECRET);
  const readDb = deps.getDb ?? getDb;
  const triggerPublish = deps.publish ?? (() => getPublishService().publish());
  const readNow = deps.now ?? (() => new Date());

  return pipeline()(async (ctx) => {
    const secret = readSecret();
    if (!secret) throw new ServiceUnavailableError();

    const authorization = ctx.request.headers.get('authorization') ?? '';
    const expected = `Bearer ${secret}`;
    if (!timingSafeEqualText(authorization, expected)) {
      throw new UnauthorizedError();
    }

    const purged = await runRetentionPurges(readDb(), readNow());
    const publish = await triggerPublish();

    return json({ ok: true, purged, publish: publish.status });
  });
}

/**
 * Cron diario (03:00 UTC en `vercel.json`): aplica todas las purgas de retención
 * (ADR-0002 §2.1) y dispara la reconstrucción diaria para mantener el listado de conciertos al día.
 */
export const GET = createDailyCronHandler();
