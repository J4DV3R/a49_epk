import type { Principal } from '@core/http/steps/auth';
import type { Repository } from '@core/repo/Repository';
import { describe, expect, it, vi } from 'vitest';
import { A49AccessPolicy, protectRepository } from './rbac';

const admin: Principal = { userId: 'u1', role: 'admin', state: 'active' };
const editor: Principal = { userId: 'u2', role: 'editor', state: 'active' };
const pending: Principal = { userId: 'u3', role: 'admin', state: 'pending_2fa' };

describe('matriz RBAC (ADR-0002 §2.2)', () => {
  const policy = new A49AccessPolicy();

  it('permite a editor contenido, media, publicar y su propia cuenta', () => {
    for (const action of ['read', 'create', 'update', 'delete']) {
      expect(policy.can(editor, action, 'content')).toBe(true);
      expect(policy.can(editor, action, 'media')).toBe(true);
    }
    expect(policy.can(editor, 'read', 'publish')).toBe(true);
    expect(policy.can(editor, 'publish', 'publish')).toBe(true);
    expect(policy.can(editor, 'read', 'account')).toBe(true);
    expect(policy.can(editor, 'delete', 'account')).toBe(true);
  });

  it('deniega a editor módulos, usuarios, auditoría, suscriptores y newsletter', () => {
    expect(policy.can(editor, 'read', 'modules')).toBe(false);
    expect(policy.can(editor, 'update', 'modules')).toBe(false);
    for (const action of ['read', 'create', 'update', 'delete']) {
      expect(policy.can(editor, action, 'users')).toBe(false);
      expect(policy.can(editor, action, 'newsletter')).toBe(false);
    }
    expect(policy.can(editor, 'read', 'audit')).toBe(false);
    expect(policy.can(editor, 'read', 'subscribers')).toBe(false);
    expect(policy.can(editor, 'export', 'subscribers')).toBe(false);
    expect(policy.can(editor, 'delete', 'subscribers')).toBe(false);
    expect(policy.can(editor, 'send', 'newsletter')).toBe(false);
  });

  it('permite a admin todas las acciones de la matriz y bloquea pending_2fa', () => {
    expect(policy.can(admin, 'update', 'modules')).toBe(true);
    expect(policy.can(admin, 'create', 'users')).toBe(true);
    expect(policy.can(admin, 'read', 'audit')).toBe(true);
    expect(policy.can(admin, 'export', 'subscribers')).toBe(true);
    expect(policy.can(admin, 'send', 'newsletter')).toBe(true);

    expect(policy.can(pending, 'read', 'content')).toBe(false);
    expect(policy.can(pending, 'read', 'users')).toBe(false);
  });

  it('el Proxy de protección bloquea el acceso al repositorio si falta permiso', async () => {
    const repo: Repository<{ id: string }> = {
      list: vi.fn(async () => [{ id: '1' }]),
      get: vi.fn(async (id) => ({ id })),
      create: vi.fn(async (d) => d),
      update: vi.fn(async (id) => ({ id })),
      delete: vi.fn(async () => undefined),
    };

    const allowed = protectRepository(repo, editor, 'content', policy);
    expect(await allowed.list()).toEqual([{ id: '1' }]);

    const denied = protectRepository(repo, editor, 'newsletter', policy);
    expect(() => denied.list()).toThrow();
    expect(() => denied.create({ id: '2' })).toThrow();
    expect(repo.list).toHaveBeenCalledTimes(1);
    expect(repo.create).not.toHaveBeenCalled();
  });
});
