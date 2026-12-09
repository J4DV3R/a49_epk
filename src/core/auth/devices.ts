import { and, eq, gt } from 'drizzle-orm';
import type { Database } from '@core/db/client';
import { knownDevices } from '@core/db/schema';

/**
 * Dispositivos conocidos en los últimos 90 días (ADR-0002 §2.1, R-07).
 * Resume el User-Agent en `<Navegador> / <Sistema>` sin guardar la cadena completa ni huellas.
 */
export const KNOWN_DEVICE_TTL_MS = 90 * 24 * 60 * 60 * 1000;

export function summarizeUserAgent(ua: string | null): string {
  if (!ua || !ua.trim()) return 'Desconocido';
  const s = ua.slice(0, 512);
  let browser = 'Navegador';
  if (/Edg\//i.test(s)) browser = 'Edge';
  else if (/Firefox\//i.test(s)) browser = 'Firefox';
  else if (/Chrome\//i.test(s) && !/Chromium\//i.test(s)) browser = 'Chrome';
  else if (/Safari\//i.test(s) && !/Chrome\//i.test(s)) browser = 'Safari';
  else if (/curl\//i.test(s)) browser = 'curl';

  let os = 'Otro';
  if (/Windows NT/i.test(s)) os = 'Windows';
  else if (/iPhone|iPad|iOS/i.test(s)) os = 'iOS';
  else if (/Android/i.test(s)) os = 'Android';
  else if (/Mac OS X|Macintosh/i.test(s)) os = 'macOS';
  else if (/Linux/i.test(s)) os = 'Linux';

  return `${browser} / ${os}`;
}

/** Comprueba si el dispositivo estuvo activo en los últimos 90 días y actualiza `last_seen_at`. */
export async function checkAndRecordDevice(
  db: Database,
  userId: string,
  uaSummary: string,
  now: Date = new Date(),
): Promise<{ isNew: boolean; uaSummary: string }> {
  const cutoff = new Date(now.getTime() - KNOWN_DEVICE_TTL_MS);
  const existing = await db
    .select({ id: knownDevices.id })
    .from(knownDevices)
    .where(
      and(
        eq(knownDevices.user_id, userId),
        eq(knownDevices.ua_summary, uaSummary),
        gt(knownDevices.last_seen_at, cutoff),
      ),
    )
    .limit(1);

  await db
    .insert(knownDevices)
    .values({
      user_id: userId,
      ua_summary: uaSummary,
      last_seen_at: now,
    })
    .onConflictDoUpdate({
      target: [knownDevices.user_id, knownDevices.ua_summary],
      set: { last_seen_at: now },
    });

  return { isNew: existing.length === 0, uaSummary };
}
