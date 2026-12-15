import { and, desc, eq, gt, isNull } from 'drizzle-orm';
import type { Database, DatabaseProvider } from '@core/db/client';
import { sessions, users } from '@core/db/schema';
import type { Role } from '@core/domain/types';
import { UnauthorizedError } from '@core/http/errors';
import type { PipelineContext } from '@core/http/pipeline';
import type { Principal, SessionResolver } from '@core/http/steps/auth';
import { generateToken, hashToken } from './crypto';

/**
 * Sesiones del panel (ADR-0002 §2.1, RNF-08):
 * - Cookie `__Host-a49_session`: `HttpOnly; Secure; SameSite=Strict; Path=/` (sin `Domain`).
 * - `pending_2fa`: solo válida para `/api/auth/2fa` durante 10 minutos; al verificarse se rota
 *   el id, el token secreto y el `csrf_token`.
 * - `active`: caduca a las 12 h de inactividad o a los 7 días como máximo.
 */
export const SESSION_COOKIE_NAME = '__Host-a49_session';
export const PENDING_2FA_TTL_MS = 10 * 60 * 1000;
export const SESSION_IDLE_TIMEOUT_MS = 12 * 60 * 60 * 1000;
export const SESSION_MAX_LIFETIME_MS = 7 * 24 * 60 * 60 * 1000;

export interface ResolvedSession extends Principal {
  email: string;
  name: string;
  uaSummary: string;
  lastSeenAt: Date;
  expiresAt: Date;
}

export interface SessionMeta {
  uaSummary: string;
  ipHash: string | null;
}

export interface CreatedSession {
  id: string;
  rawToken: string;
  csrfToken: string;
  cookie: string;
  expiresAt: Date;
}

export interface SessionInfo {
  id: string;
  state: 'pending_2fa' | 'active';
  uaSummary: string;
  lastSeenAt: Date;
  expiresAt: Date;
  createdAt: Date;
  current: boolean;
}

export function buildSessionCookie(rawToken: string, maxAgeSeconds: number): string {
  const maxAge = Math.max(0, Math.floor(maxAgeSeconds));
  return `${SESSION_COOKIE_NAME}=${rawToken}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${maxAge}`;
}

export function buildClearSessionCookie(): string {
  return `${SESSION_COOKIE_NAME}=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0`;
}

export function readSessionCookie(request: Request): string | null {
  const header = request.headers.get('cookie');
  if (!header) return null;
  for (const part of header.split(';')) {
    const eqIdx = part.indexOf('=');
    if (eqIdx === -1) continue;
    const name = part.slice(0, eqIdx).trim();
    if (name !== SESSION_COOKIE_NAME) continue;
    let value = part.slice(eqIdx + 1).trim();
    if (value.startsWith('"') && value.endsWith('"') && value.length >= 2) {
      value = value.slice(1, -1);
    }
    return value || null;
  }
  return null;
}

export class SessionService {
  readonly #db: DatabaseProvider;

  constructor(db: DatabaseProvider | Database) {
    this.#db = typeof db === 'function' ? db : () => db;
  }

  async createPending2fa(
    userId: string,
    meta: SessionMeta,
    now: Date = new Date(),
  ): Promise<CreatedSession> {
    const rawToken = generateToken(32);
    const csrfToken = generateToken(32);
    const expiresAt = new Date(now.getTime() + PENDING_2FA_TTL_MS);
    const [row] = await this.#db()
      .insert(sessions)
      .values({
        user_id: userId,
        token_hash: hashToken(rawToken),
        state: 'pending_2fa',
        csrf_token: csrfToken,
        ua_summary: meta.uaSummary,
        ip_hash: meta.ipHash,
        last_seen_at: now,
        expires_at: expiresAt,
      })
      .returning({ id: sessions.id });
    if (!row) throw new Error('No se pudo crear la sesión pending_2fa');
    return {
      id: row.id,
      rawToken,
      csrfToken,
      cookie: buildSessionCookie(rawToken, PENDING_2FA_TTL_MS / 1000),
      expiresAt,
    };
  }

  async createActive(
    userId: string,
    meta: SessionMeta,
    now: Date = new Date(),
  ): Promise<CreatedSession> {
    const rawToken = generateToken(32);
    const csrfToken = generateToken(32);
    const expiresAt = new Date(now.getTime() + SESSION_MAX_LIFETIME_MS);
    const [row] = await this.#db()
      .insert(sessions)
      .values({
        user_id: userId,
        token_hash: hashToken(rawToken),
        state: 'active',
        csrf_token: csrfToken,
        ua_summary: meta.uaSummary,
        ip_hash: meta.ipHash,
        last_seen_at: now,
        expires_at: expiresAt,
      })
      .returning({ id: sessions.id });
    if (!row) throw new Error('No se pudo crear la sesión activa');
    return {
      id: row.id,
      rawToken,
      csrfToken,
      cookie: buildSessionCookie(rawToken, SESSION_MAX_LIFETIME_MS / 1000),
      expiresAt,
    };
  }

  /**
   * Promueve una sesión `pending_2fa` a `active` rotando id, token secreto y CSRF.
   * Revoca de forma atómica la fila provisional: dos peticiones simultáneas no pueden promoverla
   * dos veces.
   */
  async promoteToActive(
    pendingSessionId: string,
    meta: SessionMeta,
    now: Date = new Date(),
  ): Promise<CreatedSession> {
    const consumed = await this.#db()
      .update(sessions)
      .set({ revoked_at: now })
      .where(
        and(
          eq(sessions.id, pendingSessionId),
          eq(sessions.state, 'pending_2fa'),
          isNull(sessions.revoked_at),
          gt(sessions.expires_at, now),
        ),
      )
      .returning({ userId: sessions.user_id });
    const row = consumed[0];
    if (!row) throw new UnauthorizedError();
    return this.createActive(row.userId, meta, now);
  }

  async resolve(rawToken: string, now: Date = new Date()): Promise<ResolvedSession | null> {
    if (!rawToken) return null;
    const tokenHash = hashToken(rawToken);
    const rows = await this.#db()
      .select({
        sessionId: sessions.id,
        userId: sessions.user_id,
        state: sessions.state,
        csrfToken: sessions.csrf_token,
        uaSummary: sessions.ua_summary,
        lastSeenAt: sessions.last_seen_at,
        expiresAt: sessions.expires_at,
        revokedAt: sessions.revoked_at,
        role: users.role,
        email: users.email,
        name: users.name,
        deletedAt: users.deleted_at,
      })
      .from(sessions)
      .innerJoin(users, eq(sessions.user_id, users.id))
      .where(eq(sessions.token_hash, tokenHash))
      .limit(1);

    const row = rows[0];
    if (!row) return null;
    if (row.revokedAt !== null || row.deletedAt !== null) return null;
    if (row.expiresAt.getTime() <= now.getTime()) return null;

    if (
      row.state === 'active' &&
      now.getTime() - row.lastSeenAt.getTime() > SESSION_IDLE_TIMEOUT_MS
    ) {
      return null;
    }

    if (row.state === 'active') {
      await this.#db()
        .update(sessions)
        .set({ last_seen_at: now })
        .where(eq(sessions.id, row.sessionId));
    }

    return {
      userId: row.userId,
      role: row.role as Role,
      email: row.email,
      name: row.name,
      sessionId: row.sessionId,
      state: row.state,
      csrfToken: row.csrfToken,
      uaSummary: row.uaSummary,
      lastSeenAt: row.state === 'active' ? now : row.lastSeenAt,
      expiresAt: row.expiresAt,
    };
  }

  async revoke(sessionId: string, userId: string, now: Date = new Date()): Promise<boolean> {
    const revoked = await this.#db()
      .update(sessions)
      .set({ revoked_at: now })
      .where(
        and(eq(sessions.id, sessionId), eq(sessions.user_id, userId), isNull(sessions.revoked_at)),
      )
      .returning({ id: sessions.id });
    return revoked.length > 0;
  }

  async revokeAllForUser(userId: string, now: Date = new Date()): Promise<void> {
    await this.#db()
      .update(sessions)
      .set({ revoked_at: now })
      .where(and(eq(sessions.user_id, userId), isNull(sessions.revoked_at)));
  }

  async listForUser(
    userId: string,
    currentSessionId?: string,
    now: Date = new Date(),
  ): Promise<SessionInfo[]> {
    const rows = await this.#db()
      .select({
        id: sessions.id,
        state: sessions.state,
        uaSummary: sessions.ua_summary,
        lastSeenAt: sessions.last_seen_at,
        expiresAt: sessions.expires_at,
        createdAt: sessions.created_at,
      })
      .from(sessions)
      .where(
        and(
          eq(sessions.user_id, userId),
          isNull(sessions.revoked_at),
          gt(sessions.expires_at, now),
        ),
      )
      .orderBy(desc(sessions.last_seen_at));

    return rows
      .filter(
        (r) =>
          r.state === 'pending_2fa' ||
          now.getTime() - r.lastSeenAt.getTime() <= SESSION_IDLE_TIMEOUT_MS,
      )
      .map((r) => ({
        ...r,
        current: r.id === currentSessionId,
      }));
  }
}

export class DbSessionResolver implements SessionResolver {
  constructor(private readonly service: SessionService | (() => SessionService)) {}

  async resolve(ctx: PipelineContext): Promise<ResolvedSession | null> {
    const preloaded = ctx.astro?.locals.principal;
    if (preloaded) return preloaded as ResolvedSession;
    const token = readSessionCookie(ctx.request);
    if (!token) return null;
    const service = typeof this.service === 'function' ? this.service() : this.service;
    return service.resolve(token, ctx.now);
  }
}
