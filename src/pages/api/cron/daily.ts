import { BACKEND_ENABLED, CRON_SECRET, VERCEL_DEPLOY_HOOK_URL } from 'astro:env/server';
import { timingSafeEqualText } from '@core/auth/crypto';
import { getDb, type Database } from '@core/db';
import { getPublishService, type PublishResult } from '@core/events';
import { VercelDeployHook } from '@core/events/deployHook';
import { parseBackendEnabled } from '@core/http/backendGate';
import { DbRateLimitStore } from '@core/http/DbRateLimitStore';
import { defaultIpHasher } from '@core/http/defaults';
import { ServiceUnavailableError, UnauthorizedError } from '@core/http/errors';
import { pipeline, type Step } from '@core/http/pipeline';
import { json } from '@core/http/responses';
import { MemoryRateLimitStore, rateLimit } from '@core/http/steps/rateLimit';
import { runRetentionPurges } from '@core/privacy/retention';

export const prerender = false;

export interface DailyCronDeps {
  getSecret?: () => string;
  getDb?: () => Database;
  publish?: () => Promise<PublishResult>;
  now?: () => Date;
  backendEnabled?: () => boolean;
  /** Con el backend apagado: relanza el despliegue sin base de datos. */
  rebuild?: () => Promise<'triggered' | 'skipped'>;
}

/** Deploy hook de producción, si está configurado; si no, no hace nada. */
async function rebuildWithoutBackend(): Promise<'triggered' | 'skipped'> {
  if (!VERCEL_DEPLOY_HOOK_URL) {
    console.info('[cron] sin VERCEL_DEPLOY_HOOK_URL: no se relanza la publicación');
    return 'skipped';
  }
  await new VercelDeployHook(VERCEL_DEPLOY_HOOK_URL).trigger();
  return 'triggered';
}

export function createDailyCronHandler(deps: DailyCronDeps = {}) {
  const readSecret = deps.getSecret ?? (() => CRON_SECRET);
  const readDb = deps.getDb ?? getDb;
  const triggerPublish = deps.publish ?? (() => getPublishService().publish());
  const readNow = deps.now ?? (() => new Date());
  const isBackendEnabled = deps.backendEnabled ?? (() => parseBackendEnabled(BACKEND_ENABLED));
  const rebuild = deps.rebuild ?? rebuildWithoutBackend;
  const memStore = new MemoryRateLimitStore();
  const limitCron: Step = rateLimit({
    bucket: 'cron-daily',
    limit: 20,
    windowSeconds: 900,
    store: () => (isBackendEnabled() ? new DbRateLimitStore(readDb) : memStore),
    hasher: defaultIpHasher,
  });

  return pipeline(limitCron)(async (ctx) => {
    const secret = readSecret();
    if (!secret) throw new ServiceUnavailableError();

    const authorization = ctx.request.headers.get('authorization') ?? '';
    const expected = `Bearer ${secret}`;
    if (!timingSafeEqualText(authorization, expected)) {
      throw new UnauthorizedError();
    }

    // Backend apagado: no hay base de datos que purgar; solo se recompila la web, para que los
    // conciertos pasen solos de "próximos" a "anteriores".
    if (!isBackendEnabled()) {
      return json({ ok: true, purged: [], publish: await rebuild() });
    }

    const purged = await runRetentionPurges(readDb(), readNow());
    const publish = await triggerPublish();

    return json({ ok: true, purged, publish: publish.status });
  });
}

/**
 * Cron diario (03:00 UTC en `vercel.json`): aplica todas las purgas de retención
 * (ADR-0002 §2.1) y dispara la reconstrucción diaria para mantener el listado de conciertos al día.
 * Con el backend apagado solo hace la reconstrucción (necesita `CRON_SECRET` y
 * `VERCEL_DEPLOY_HOOK_URL` en Vercel).
 */
export const GET = createDailyCronHandler();
