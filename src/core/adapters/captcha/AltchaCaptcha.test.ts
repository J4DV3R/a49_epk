import { solveChallenge, type Challenge } from 'altcha-lib';
import { deriveKey } from 'altcha-lib/algorithms/pbkdf2';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { altchaUsed } from '../../db/schema';
import { createTestDatabase, type TestDatabase } from '../../db/testing';
import { AltchaCaptcha } from './AltchaCaptcha';
import { DbReplayStore, MemoryReplayStore } from './replay';

// Dificultad mínima para que las pruebas sean rápidas; la lógica es la misma.
const FAST = { cost: 1, counter: [1, 20] as const };

async function solve(challenge: Challenge): Promise<string> {
  const solution = await solveChallenge({ challenge, deriveKey });
  if (!solution) throw new Error('no se pudo resolver el reto');
  return Buffer.from(JSON.stringify({ challenge, solution })).toString('base64');
}

describe('AltchaCaptcha', () => {
  it('crea retos firmados que caducan y no llevan secretos', async () => {
    const now = new Date('2026-12-08T10:00:00Z');
    const captcha = new AltchaCaptcha({
      hmacKey: 'clave-secreta',
      replay: new MemoryReplayStore(),
      now: () => now,
      ...FAST,
    });
    const challenge = await captcha.createChallenge();
    expect(challenge.signature).toMatch(/^[0-9a-f]{64}$/);
    expect(challenge.parameters.algorithm).toBe('PBKDF2/SHA-256');
    expect(challenge.parameters.expiresAt).toBe(now.getTime() / 1000 + 600);
    expect(JSON.stringify(challenge)).not.toContain('clave-secreta');
  });

  it('acepta una solución válida una sola vez (anti-replay)', async () => {
    const captcha = new AltchaCaptcha({ hmacKey: 'k', replay: new MemoryReplayStore(), ...FAST });
    const payload = await solve(await captcha.createChallenge());
    expect(await captcha.verify(payload)).toBe(true);
    expect(await captcha.verify(payload)).toBe(false);
  });

  it('rechaza un reto caducado', async () => {
    let now = new Date('2026-12-08T10:00:00Z');
    const captcha = new AltchaCaptcha({
      hmacKey: 'k',
      replay: new MemoryReplayStore(),
      ttlSeconds: 60,
      now: () => now,
      ...FAST,
    });
    const payload = await solve(await captcha.createChallenge());
    now = new Date('2026-12-08T10:01:01Z');
    expect(await captcha.verify(payload)).toBe(false);
  });

  it('rechaza retos firmados con otra clave o manipulados', async () => {
    const replay = new MemoryReplayStore();
    const ours = new AltchaCaptcha({ hmacKey: 'k', replay, ...FAST });
    const theirs = new AltchaCaptcha({ hmacKey: 'otra', replay, ...FAST });
    expect(await ours.verify(await solve(await theirs.createChallenge()))).toBe(false);

    // Se resuelve el reto auténtico y después se alteran sus parámetros firmados.
    const genuine = await solve(await ours.createChallenge());
    const decoded = JSON.parse(Buffer.from(genuine, 'base64').toString()) as {
      challenge: Challenge;
    };
    decoded.challenge.parameters.expiresAt = (decoded.challenge.parameters.expiresAt ?? 0) + 3600;
    const tampered = Buffer.from(JSON.stringify(decoded)).toString('base64');
    expect(await ours.verify(tampered)).toBe(false);
    expect(await ours.verify(genuine)).toBe(true);
  });

  it('rechaza payloads mal formados sin lanzar', async () => {
    const captcha = new AltchaCaptcha({ hmacKey: 'k', replay: new MemoryReplayStore(), ...FAST });
    for (const payload of ['', 'no-es-base64', Buffer.from('[]').toString('base64'), 'e30=']) {
      expect(await captcha.verify(payload)).toBe(false);
    }
  });

  it('exige clave HMAC', () => {
    expect(() => new AltchaCaptcha({ hmacKey: '', replay: new MemoryReplayStore() })).toThrow();
  });
});

describe('DbReplayStore (tabla altcha_used)', () => {
  let t: TestDatabase;

  beforeAll(async () => {
    t = await createTestDatabase();
  });
  afterAll(() => t.close());
  beforeEach(() => t.reset());

  it('marca cada reto una sola vez, también con peticiones simultáneas', async () => {
    const store = new DbReplayStore(() => t.db);
    const expires = new Date('2026-12-08T10:10:00Z');
    const results = await Promise.all([1, 2, 3].map(() => store.markUsed('nonce-1', expires)));
    expect(results.filter(Boolean)).toHaveLength(1);
    expect(await store.markUsed('nonce-2', expires)).toBe(true);
    const rows = await t.db.select().from(altchaUsed);
    expect(rows.map((row) => row.id).sort()).toEqual(['nonce-1', 'nonce-2']);
    expect(rows[0]?.expires_at).toEqual(expires);
  });

  it('con AltchaCaptcha: el mismo payload no vale dos veces', async () => {
    const captcha = new AltchaCaptcha({
      hmacKey: 'k',
      replay: new DbReplayStore(() => t.db),
      ...FAST,
    });
    const payload = await solve(await captcha.createChallenge());
    expect(await captcha.verify(payload)).toBe(true);
    expect(await captcha.verify(payload)).toBe(false);
  });
});

describe('MemoryReplayStore', () => {
  it('olvida los retos caducados', async () => {
    let now = new Date('2026-12-08T10:00:00Z');
    const store = new MemoryReplayStore(() => now);
    expect(await store.markUsed('a', new Date('2026-12-08T10:05:00Z'))).toBe(true);
    expect(await store.markUsed('a', new Date('2026-12-08T10:05:00Z'))).toBe(false);
    now = new Date('2026-12-08T10:06:00Z');
    expect(await store.markUsed('a', new Date('2026-12-08T10:16:00Z'))).toBe(true);
  });
});
