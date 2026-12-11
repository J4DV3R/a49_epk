import { getAuthRuntime, requireAuth, requireRole } from '@core/auth';
import { mediaUsages } from '@core/content/mediaUsages';
import { pipeline } from '@core/http/pipeline';
import { json } from '@core/http/responses';

export const prerender = false;

/** Dónde se usa cada archivo de la biblioteca ("Se usa en…" del panel). */
export const GET = pipeline(
  requireAuth(),
  requireRole('read', 'media'),
)(async () => json({ usages: await mediaUsages(getAuthRuntime().db()) }));
