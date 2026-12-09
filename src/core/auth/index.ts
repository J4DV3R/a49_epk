import { TOTP_ENCRYPTION_KEY } from 'astro:env/server';
import { getMailAdapter, type MailAdapter } from '@core/adapters/mail';
import { getDb, type DatabaseProvider } from '@core/db';
import {
  getEventBus,
  getPublishService,
  PublishService,
  type DomainEvents,
  type EventBus,
} from '@core/events';
import { NullDeployHook } from '@core/events/deployHook';
import { defaultIpHasher, defaultRateLimitStore } from '@core/http/defaults';
import { ServiceUnavailableError } from '@core/http/errors';
import type { IpHasher } from '@core/http/ipHash';
import type { Step } from '@core/http/pipeline';
import { audit, type AuditSink } from '@core/http/steps/audit';
import { auth, type AuthOptions, type AuthStep, type SessionResolver } from '@core/http/steps/auth';
import { rateLimit, type RateLimitStore } from '@core/http/steps/rateLimit';
import { rbac } from '@core/http/steps/rbac';
import { SettingsRepository } from '@core/repo/SettingsRepository';
import { DbAuditSink } from './audit';
import { parseEncryptionKey } from './crypto';
import { accessPolicy } from './rbac';
import { DbSessionResolver, SessionService } from './sessions';

/**
 * Composición de seguridad y cuentas en el servidor (WP4).
 * Centraliza el cableado de sesión, clave AES-GCM, auditoría y eventos, con gancho
 * `setAuthRuntime` para las pruebas de integración sobre PGlite.
 */
export interface AuthRuntime {
  db: DatabaseProvider;
  encryptionKey: () => Buffer;
  sessions: SessionService;
  resolver: SessionResolver;
  auditSink: AuditSink;
  mail: () => MailAdapter;
  eventBus: () => EventBus<DomainEvents>;
  publishService: () => PublishService;
  rateLimitStore: () => RateLimitStore;
  ipHasher: IpHasher;
  checkPwned: boolean;
}

let cachedKey: Buffer | undefined;
let prodRuntime: AuthRuntime | undefined;
let overrideRuntime: AuthRuntime | undefined;

function resolveProdEncryptionKey(): Buffer {
  if (!cachedKey) {
    if (!TOTP_ENCRYPTION_KEY) {
      throw new ServiceUnavailableError({ cause: new Error('Falta TOTP_ENCRYPTION_KEY') });
    }
    try {
      cachedKey = parseEncryptionKey(TOTP_ENCRYPTION_KEY);
    } catch (cause) {
      throw new ServiceUnavailableError({ cause });
    }
  }
  return cachedKey;
}

function createProdRuntime(): AuthRuntime {
  const sessions = new SessionService(getDb);
  return {
    db: getDb,
    encryptionKey: resolveProdEncryptionKey,
    sessions,
    resolver: new DbSessionResolver(sessions),
    auditSink: new DbAuditSink(getDb),
    mail: getMailAdapter,
    eventBus: getEventBus,
    publishService: getPublishService,
    rateLimitStore: defaultRateLimitStore,
    ipHasher: defaultIpHasher,
    checkPwned: true,
  };
}

export function getAuthRuntime(): AuthRuntime {
  if (overrideRuntime) return overrideRuntime;
  prodRuntime ??= createProdRuntime();
  return prodRuntime;
}

export interface AuthRuntimeOverride {
  db?: DatabaseProvider;
  encryptionKey?: () => Buffer;
  sessions?: SessionService;
  resolver?: SessionResolver;
  auditSink?: AuditSink;
  mail?: () => MailAdapter;
  eventBus?: () => EventBus<DomainEvents>;
  publishService?: () => PublishService;
  rateLimitStore?: () => RateLimitStore;
  ipHasher?: IpHasher;
  checkPwned?: boolean;
}

/** Sustituye el entorno de autenticación en tests; `undefined` lo restablece. */
export function setAuthRuntime(overrides: AuthRuntimeOverride | undefined): void {
  if (!overrides) {
    overrideRuntime = undefined;
    return;
  }
  const db = overrides.db ?? getDb;
  const sessions = overrides.sessions ?? new SessionService(db);
  overrideRuntime = {
    db,
    encryptionKey: overrides.encryptionKey ?? resolveProdEncryptionKey,
    sessions,
    resolver: overrides.resolver ?? new DbSessionResolver(sessions),
    auditSink: overrides.auditSink ?? new DbAuditSink(db),
    mail: overrides.mail ?? getMailAdapter,
    eventBus: overrides.eventBus ?? getEventBus,
    publishService:
      overrides.publishService ??
      (() =>
        new PublishService({
          store: new SettingsRepository(db),
          hook: new NullDeployHook(),
        })),
    rateLimitStore: overrides.rateLimitStore ?? defaultRateLimitStore,
    ipHasher: overrides.ipHasher ?? defaultIpHasher,
    checkPwned: overrides.checkPwned ?? true,
  };
}

export function requireAuth(options?: AuthOptions): AuthStep {
  return auth(() => getAuthRuntime().resolver, options);
}

export function requireRole(
  action: string,
  resource: string | ((ctx: Parameters<Step>[0]) => string),
): Step {
  return rbac(accessPolicy, action, resource);
}

export function auditStep(): Step {
  return audit({
    sink: () => getAuthRuntime().auditSink,
    hasher: (ip, now) => getAuthRuntime().ipHasher(ip, now),
  });
}

export function limitAuthIp(bucket: string, limit: number, windowSeconds: number): Step {
  return rateLimit({
    bucket,
    limit,
    windowSeconds,
    store: () => getAuthRuntime().rateLimitStore(),
    hasher: (ip, now) => getAuthRuntime().ipHasher(ip, now),
  });
}
