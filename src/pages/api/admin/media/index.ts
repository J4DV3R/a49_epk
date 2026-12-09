import { asc } from 'drizzle-orm';
import { auditStep, getAuthRuntime, requireAuth, requireRole } from '@core/auth';
import { getStorageAdapter, MAX_UPLOAD_BYTES } from '@core/adapters/storage';
import { mediaCreateSchema } from '@core/content/media';
import { media } from '@core/db/schema';
import { MEDIA_KINDS, type MediaKind } from '@core/domain/enums';
import { BadRequestError, ServiceUnavailableError, ValidationError } from '@core/http/errors';
import { createPipeline } from '@core/http/pipeline';
import { json } from '@core/http/responses';
import { recordAudit } from '@core/http/steps/audit';
import { csrf } from '@core/http/steps/csrf';

export const prerender = false;

const authUser = requireAuth();
const uploadPipeline = createPipeline({ maxBodyBytes: MAX_UPLOAD_BYTES + 256_000 });

function textField(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed ? trimmed : undefined;
}

function intField(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isInteger(value)) return value;
  if (typeof value !== 'string' || !value.trim()) return undefined;
  const parsed = Number(value);
  return Number.isInteger(parsed) ? parsed : undefined;
}

function parseAlt(form: Record<string, unknown>): { es: string; en?: string } | undefined {
  const rawAlt = textField(form.alt);
  if (rawAlt) {
    try {
      return JSON.parse(rawAlt) as { es: string; en?: string };
    } catch {
      return { es: rawAlt };
    }
  }
  const es = textField(form.alt_es);
  const en = textField(form.alt_en);
  if (!es && !en) return undefined;
  return { es: es ?? '', ...(en ? { en } : {}) };
}

export const GET = uploadPipeline(
  authUser,
  requireRole('read', 'media'),
)(async () => {
  const items = await getAuthRuntime().db().select().from(media).orderBy(asc(media.created_at));
  return json({ items });
});

/**
 * Sube un archivo mediante `StorageAdapter` (ADR-0002 §1.2, RF-35), guarda sus metadatos
 * en `media` y emite `media.committed`.
 */
export const POST = uploadPipeline(
  authUser,
  requireRole('create', 'media'),
  csrf(),
  auditStep(),
)(async (ctx) => {
  const storage = getStorageAdapter();
  if (!storage) throw new ServiceUnavailableError();

  const body = await ctx.body();
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new BadRequestError();
  }
  const form = body as Record<string, unknown>;
  const file = form.file;
  if (!(file instanceof Blob) || typeof (file as File).name !== 'string') {
    throw new ValidationError(['file']);
  }

  const rawKind = textField(form.kind) ?? 'image';
  if (!(MEDIA_KINDS as readonly string[]).includes(rawKind)) {
    throw new ValidationError(['kind']);
  }
  const kind = rawKind as MediaKind;
  const name = textField(form.name);
  const version = textField(form.version);
  const data = new Uint8Array(await file.arrayBuffer());

  const stored = await storage.put({
    kind,
    filename: (file as File).name,
    data,
    ...(file.type ? { contentType: file.type } : {}),
    ...(name ? { name } : {}),
    ...(version ? { version } : {}),
  });

  const alt = parseAlt(form);
  const credit = textField(form.credit);
  const bwFilter = textField(form.bw_filter);
  const width = intField(form.width);
  const height = intField(form.height);

  try {
    const parsed = mediaCreateSchema.parse({
      kind: stored.kind,
      path: stored.path,
      content_type: stored.contentType,
      size: stored.size,
      ...(width !== undefined ? { width } : {}),
      ...(height !== undefined ? { height } : {}),
      ...(alt !== undefined ? { alt } : {}),
      ...(credit !== undefined ? { credit } : {}),
      ...(bwFilter !== undefined ? { bw_filter: bwFilter } : {}),
    });

    const [created] = await getAuthRuntime().db().insert(media).values(parsed).returning();
    if (!created) throw new Error('No se pudo guardar el registro de media');

    const principal = authUser.get(ctx);
    await getAuthRuntime().eventBus().emit('media.committed', {
      path: created.path,
      commit: stored.commit,
      userId: principal.userId,
    });

    recordAudit(ctx, {
      action: 'media.uploaded',
      entity: 'media',
      entity_id: created.id,
      diff: { path: created.path, kind: created.kind },
    });

    return json({ item: created, commit: stored.commit ?? null }, { status: 201 });
  } catch (error) {
    await storage.delete(stored.path).catch(() => undefined);
    throw error;
  }
});
