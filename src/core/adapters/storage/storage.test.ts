import { afterEach, describe, expect, it, vi } from 'vitest';
import { HttpError } from '../../http/errors';
import {
  CONTENTS_API_MAX_BYTES,
  GitHubRepoStorage,
  MEDIA_COMMIT_PREFIX,
} from './GitHubRepoStorage';
import { getStorageAdapter, setStorageAdapter } from './index';
import { MemoryStorage } from './MemoryStorage';
import { isAllowedPath, MAX_FILE_BYTES, planUpload, slugify, sniffFileType } from './policy';
import type { UploadInput } from './types';

const bytes = (...parts: (string | number[])[]) =>
  new Uint8Array(
    parts.flatMap((part) =>
      typeof part === 'string' ? [...part].map((char) => char.charCodeAt(0)) : part,
    ),
  );

const FILES = {
  jpg: bytes([0xff, 0xd8, 0xff, 0xe0], 'JFIF'),
  png: bytes([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 'IHDR'),
  webp: bytes('RIFF', [0, 0, 0, 0], 'WEBPVP8 '),
  avif: bytes([0, 0, 0, 24], 'ftyp', 'avif', [0, 0, 0, 0], 'mif1', 'miaf'),
  avifCompatible: bytes([0, 0, 0, 24], 'ftyp', 'mif1', [0, 0, 0, 0], 'miaf', 'avif'),
  heic: bytes([0, 0, 0, 24], 'ftyp', 'heic', [0, 0, 0, 0], 'mif1', 'heic'),
  pdf: bytes('%PDF-1.7\n'),
  svg: bytes('<svg xmlns="http://www.w3.org/2000/svg"><script/></svg>'),
  gif: bytes('GIF89a'),
  html: bytes('<!DOCTYPE html>'),
};

const NOW = new Date('2026-12-08T10:00:00Z');
const fixed = { now: NOW, newId: () => 'abc123' };

const image = (overrides: Partial<UploadInput> = {}): UploadInput => ({
  kind: 'image',
  filename: 'Cartel Fun Club.JPEG',
  data: FILES.jpg,
  contentType: 'image/jpeg',
  ...overrides,
});

const rider = (overrides: Partial<UploadInput> = {}): UploadInput => ({
  kind: 'document',
  filename: 'rider.pdf',
  name: 'Rider técnico',
  version: 'v2.1',
  data: FILES.pdf,
  contentType: 'application/pdf',
  ...overrides,
});

function httpError(fn: () => unknown): { status: number; code: string } {
  try {
    fn();
  } catch (error) {
    if (error instanceof HttpError) return { status: error.status, code: error.code };
    throw error;
  }
  throw new Error('no lanzó');
}

describe('política de archivos', () => {
  it('reconoce el tipo real por la firma, no por el nombre', () => {
    expect(sniffFileType(FILES.jpg)).toBe('jpg');
    expect(sniffFileType(FILES.png)).toBe('png');
    expect(sniffFileType(FILES.webp)).toBe('webp');
    expect(sniffFileType(FILES.avif)).toBe('avif');
    expect(sniffFileType(FILES.avifCompatible)).toBe('avif');
    expect(sniffFileType(FILES.pdf)).toBe('pdf');
    for (const other of [FILES.heic, FILES.svg, FILES.gif, FILES.html, new Uint8Array()]) {
      expect(sniffFileType(other)).toBeNull();
    }
  });

  it('genera slugs ASCII seguros para rutas', () => {
    expect(slugify('Rider Técnico 2026!')).toBe('rider-tecnico-2026');
    expect(slugify('../../etc/passwd')).toBe('etc-passwd');
    expect(slugify('Ñandú — año')).toBe('nandu-ano');
    expect(slugify('***')).toBe('archivo');
    const long = slugify(`${'a'.repeat(59)} b`);
    expect(long.length).toBeLessThanOrEqual(60);
    expect(long.endsWith('-')).toBe(false);
  });

  it('las imágenes van a src/assets/media/<año>/<id>-<slug>.<ext>', () => {
    expect(planUpload(image(), fixed)).toEqual({
      path: 'src/assets/media/2026/abc123-cartel-fun-club.jpg',
      kind: 'image',
      contentType: 'image/jpeg',
      size: FILES.jpg.byteLength,
    });
    const png = planUpload(
      image({ filename: 'x.png', data: FILES.png, contentType: undefined, name: 'Foto banda' }),
      fixed,
    );
    expect(png.path).toBe('src/assets/media/2026/abc123-foto-banda.png');
  });

  it('una foto o un logo en JPG o PNG se pueden subir como archivo descargable del kit', () => {
    expect(
      planUpload(
        rider({
          filename: 'Logo A-49.png',
          name: undefined,
          data: FILES.png,
          contentType: 'image/png',
        }),
        fixed,
      ).path,
    ).toBe('public/media/docs/logo-a-49-v2.1.png');
  });

  it('los documentos van a public/media/docs/<slug>-v<versión>.pdf', () => {
    expect(planUpload(rider(), fixed).path).toBe('public/media/docs/rider-tecnico-v2.1.pdf');
    expect(planUpload(rider({ name: undefined, version: '3' }), fixed).path).toBe(
      'public/media/docs/rider-v3.pdf',
    );
  });

  it.each([
    ['vacío', image({ data: new Uint8Array() }), 400, 'empty_file'],
    [
      'demasiado grande',
      image({ data: new Uint8Array(MAX_FILE_BYTES.image + 1) }),
      413,
      'payload_too_large',
    ],
    [
      'SVG',
      image({ filename: 'logo.svg', data: FILES.svg, contentType: 'image/svg+xml' }),
      415,
      'unsupported_media_type',
    ],
    [
      'GIF',
      image({ filename: 'a.gif', data: FILES.gif, contentType: 'image/gif' }),
      415,
      'unsupported_media_type',
    ],
    [
      'extensión que no coincide con el contenido',
      image({ data: FILES.png }),
      415,
      'unsupported_media_type',
    ],
    ['HTML disfrazado de JPG', image({ data: FILES.html }), 415, 'unsupported_media_type'],
    ['tipo declarado distinto', image({ contentType: 'image/png' }), 415, 'unsupported_media_type'],
    [
      'PDF como imagen',
      image({ filename: 'a.pdf', data: FILES.pdf, contentType: 'application/pdf' }),
      415,
      'unsupported_media_type',
    ],
    [
      'WebP como documento (solo PDF, JPG y PNG se descargan tal cual)',
      rider({ filename: 'a.webp', data: FILES.webp, contentType: 'image/webp' }),
      415,
      'unsupported_media_type',
    ],
    ['documento sin versión', rider({ version: undefined }), 400, 'invalid_version'],
    ['versión con barras', rider({ version: '1/../../x' }), 400, 'invalid_version'],
    ['tipo de media desconocido', { ...image(), kind: 'video' as never }, 400, 'invalid_kind'],
  ])('rechaza: %s', (_case, input, status, code) => {
    const error = httpError(() => planUpload(input, fixed));
    expect(error.status).toBe(status);
    expect(error.code).toBe(code);
  });

  it('solo admite rutas de las dos carpetas del panel', () => {
    expect(isAllowedPath('src/assets/media/2026/abc123-cartel.jpg')).toBe(true);
    expect(isAllowedPath('public/media/docs/rider-tecnico-v2.1.pdf')).toBe(true);
    for (const path of [
      '.github/workflows/deploy.yml',
      'src/pages/index.astro',
      'src/assets/media/2026/../../../package.json',
      'src/assets/media/2026/abc123-logo.svg',
      'src/assets/media/abc123-cartel.jpg',
      'public/media/docs/rider.html',
      'public/media/docs/rider.pdf',
      '/src/assets/media/2026/abc123-cartel.jpg',
      'src\\assets\\media\\2026\\abc123-cartel.jpg',
    ]) {
      expect(isAllowedPath(path), path).toBe(false);
    }
  });
});

describe('MemoryStorage', () => {
  it('guarda, nunca sobrescribe y borra solo rutas permitidas', async () => {
    const storage = new MemoryStorage({ now: () => NOW, newId: () => 'abc123' });
    const stored = await storage.put(image());
    expect(stored.path).toBe('src/assets/media/2026/abc123-cartel-fun-club.jpg');
    expect(storage.files.get(stored.path)).toEqual(FILES.jpg);
    await expect(storage.put(image())).rejects.toMatchObject({ status: 409 });
    await storage.delete(stored.path);
    expect(storage.files.size).toBe(0);
    await expect(storage.delete(stored.path)).rejects.toMatchObject({ status: 404 });
    await expect(storage.delete('src/pages/index.astro')).rejects.toMatchObject({ status: 400 });
  });

  it('sustituye: guarda el nuevo y borra el anterior si es del panel', async () => {
    const storage = new MemoryStorage({ now: () => NOW, newId: () => 'abc123' });
    const old = await storage.put(rider({ version: '1' }));
    const stored = await storage.replace(rider({ version: '2' }), old.path);
    expect(stored.path).toBe('public/media/docs/rider-tecnico-v2.pdf');
    expect([...storage.files.keys()]).toEqual([stored.path]);
    // Las fotos de siempre (`/img/…`) no se tocan: solo se añade la nueva.
    await expect(storage.replace(image(), '/img/logo.jpg')).rejects.toMatchObject({ status: 400 });
    expect((await storage.replace(image(), null)).path).toContain('src/assets/media/2026/');
  });

  it('aplica las mismas reglas que el almacén real', async () => {
    await expect(new MemoryStorage().put(image({ data: FILES.svg }))).rejects.toMatchObject({
      status: 415,
    });
  });
});

describe('GitHubRepoStorage (API de GitHub simulada)', () => {
  const TOKEN = 'github_pat_SECRETO';

  function setup(...responses: Response[]) {
    const calls: {
      url: string;
      method: string;
      headers: Record<string, string>;
      body?: unknown;
    }[] = [];
    const fetch = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      calls.push({
        url: String(url),
        method: init?.method ?? 'GET',
        headers: init?.headers as Record<string, string>,
        body: init?.body ? JSON.parse(String(init.body)) : undefined,
      });
      const next = responses.shift();
      if (!next) throw new Error('petición inesperada');
      return next;
    });
    const logs: string[] = [];
    const storage = new GitHubRepoStorage({
      token: TOKEN,
      repo: 'a49/web',
      branch: 'develop',
      fetch,
      now: () => NOW,
      newId: () => 'abc123',
      log: (message) => logs.push(message),
    });
    return { storage, calls, logs, fetch };
  }

  const reply = (status: number, body: unknown = {}) =>
    new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

  it('sube con un commit "media:" a la rama, sin sha (no sobrescribe)', async () => {
    const { storage, calls } = setup(reply(201, { commit: { sha: 'c0ffee' } }));
    const stored = await storage.put(image());
    expect(stored).toEqual({
      path: 'src/assets/media/2026/abc123-cartel-fun-club.jpg',
      kind: 'image',
      contentType: 'image/jpeg',
      size: FILES.jpg.byteLength,
      commit: 'c0ffee',
    });
    expect(calls).toHaveLength(1);
    const [call] = calls;
    expect(call?.method).toBe('PUT');
    expect(call?.url).toBe(
      'https://api.github.com/repos/a49/web/contents/src/assets/media/2026/abc123-cartel-fun-club.jpg',
    );
    expect(call?.headers).toMatchObject({
      Authorization: `Bearer ${TOKEN}`,
      'X-GitHub-Api-Version': '2022-11-28',
      Accept: 'application/vnd.github+json',
    });
    expect(call?.body).toEqual({
      message: `${MEDIA_COMMIT_PREFIX} añadir src/assets/media/2026/abc123-cartel-fun-club.jpg`,
      content: Buffer.from(FILES.jpg).toString('base64'),
      branch: 'develop',
    });
  });

  it('si el archivo ya existe (422), responde 409 sin sobrescribir', async () => {
    const { storage, calls } = setup(reply(422));
    await expect(storage.put(rider())).rejects.toMatchObject({ status: 409 });
    expect(calls).toHaveLength(1);
  });

  it('si la rama ha avanzado (409), reintenta una sola vez', async () => {
    const ok = setup(reply(409), reply(201, { commit: { sha: 'abc' } }));
    expect((await ok.storage.put(image())).commit).toBe('abc');
    expect(ok.calls).toHaveLength(2);

    const ko = setup(reply(409), reply(409));
    await expect(ko.storage.put(image())).rejects.toMatchObject({ status: 503 });
    expect(ko.calls).toHaveLength(2);
  });

  it('los fallos de GitHub dan 503 y el log no lleva el token', async () => {
    const { storage, logs } = setup(reply(500, { message: 'Bad credentials' }));
    await expect(storage.put(image())).rejects.toMatchObject({ status: 503, code: 'unavailable' });
    expect(logs).toEqual(['[storage] GitHub no pudo subir el archivo (HTTP 500)']);
    expect(logs.join()).not.toContain(TOKEN);
  });

  it('no llama a GitHub si el archivo no cumple las reglas', async () => {
    const { storage, fetch } = setup();
    await expect(storage.put(image({ filename: 'x.svg', data: FILES.svg }))).rejects.toMatchObject({
      status: 415,
    });
    await expect(storage.delete('.github/workflows/deploy.yml')).rejects.toMatchObject({
      status: 400,
    });
    expect(fetch).not.toHaveBeenCalled();
  });

  it('borra consultando primero el sha en la rama', async () => {
    const path = 'public/media/docs/rider-tecnico-v2.1.pdf';
    const { storage, calls } = setup(reply(200, { sha: 'f00' }), reply(200));
    await storage.delete(path);
    expect(calls.map((call) => `${call.method} ${call.url}`)).toEqual([
      `GET https://api.github.com/repos/a49/web/contents/${path}?ref=develop`,
      `DELETE https://api.github.com/repos/a49/web/contents/${path}`,
    ]);
    expect(calls[1]?.body).toEqual({
      message: `${MEDIA_COMMIT_PREFIX} borrar ${path}`,
      sha: 'f00',
      branch: 'develop',
    });
  });

  it('sustituye en un solo commit: archivo nuevo y anterior borrado, sin forzar la rama', async () => {
    const previous = 'public/media/docs/rider-tecnico-v1.pdf';
    const { storage, calls } = setup(
      reply(404),
      reply(201, { sha: 'blob1' }),
      reply(200, { object: { sha: 'head1' } }),
      reply(200, { tree: { sha: 'tree0' } }),
      reply(201, { sha: 'tree1' }),
      reply(201, { sha: 'commit1' }),
      reply(200, { object: { sha: 'commit1' } }),
    );
    const stored = await storage.replace(rider({ version: '2' }), previous);
    expect(stored).toMatchObject({
      path: 'public/media/docs/rider-tecnico-v2.pdf',
      commit: 'commit1',
    });
    const api = 'https://api.github.com/repos/a49/web';
    expect(calls.map((call) => `${call.method} ${call.url}`)).toEqual([
      `GET ${api}/contents/public/media/docs/rider-tecnico-v2.pdf?ref=develop`,
      `POST ${api}/git/blobs`,
      `GET ${api}/git/ref/heads/develop`,
      `GET ${api}/git/commits/head1`,
      `POST ${api}/git/trees`,
      `POST ${api}/git/commits`,
      `PATCH ${api}/git/refs/heads/develop`,
    ]);
    expect(calls[4]?.body).toEqual({
      base_tree: 'tree0',
      tree: [
        { path: stored.path, mode: '100644', type: 'blob', sha: 'blob1' },
        { path: previous, mode: '100644', type: 'blob', sha: null },
      ],
    });
    expect(calls[5]?.body).toMatchObject({
      message: `${MEDIA_COMMIT_PREFIX} sustituir ${previous} por ${stored.path}`,
      parents: ['head1'],
    });
    expect(calls[6]?.body).toEqual({ sha: 'commit1', force: false });
  });

  it('un archivo grande nuevo se sube con la API de datos de git, en un commit "añadir"', async () => {
    const big = new Uint8Array(CONTENTS_API_MAX_BYTES + 1);
    big.set(FILES.pdf);
    const { storage, calls } = setup(
      reply(404),
      reply(201, { sha: 'blob1' }),
      reply(200, { object: { sha: 'head1' } }),
      reply(200, { tree: { sha: 'tree0' } }),
      reply(201, { sha: 'tree1' }),
      reply(201, { sha: 'commit1' }),
      reply(200, { object: { sha: 'commit1' } }),
    );
    const stored = await storage.put(rider({ data: big }));
    expect(stored).toMatchObject({
      path: 'public/media/docs/rider-tecnico-v2.1.pdf',
      commit: 'commit1',
    });
    expect(calls.map((call) => call.method)).toEqual([
      'GET',
      'POST',
      'GET',
      'GET',
      'POST',
      'POST',
      'PATCH',
    ]);
    expect(calls[4]?.body).toMatchObject({ tree: [{ path: stored.path, sha: 'blob1' }] });
    expect(calls[5]?.body).toMatchObject({
      message: `${MEDIA_COMMIT_PREFIX} añadir ${stored.path}`,
    });
  });

  it('al sustituir, si el archivo nuevo ya existe da 409 y no sube nada', async () => {
    const { storage, calls } = setup(reply(200, { sha: 'x' }));
    await expect(
      storage.replace(rider({ version: '2' }), 'public/media/docs/rider-tecnico-v1.pdf'),
    ).rejects.toMatchObject({ status: 409 });
    expect(calls).toHaveLength(1);
  });

  it('al sustituir, si la rama avanzó, rehace el commit sobre la nueva cabeza una vez', async () => {
    const { storage, calls } = setup(
      reply(404),
      reply(201, { sha: 'blob1' }),
      reply(200, { object: { sha: 'head1' } }),
      reply(200, { tree: { sha: 'tree0' } }),
      reply(201, { sha: 'tree1' }),
      reply(201, { sha: 'commit1' }),
      reply(422),
      reply(200, { object: { sha: 'head2' } }),
      reply(200, { tree: { sha: 'tree2' } }),
      reply(201, { sha: 'tree3' }),
      reply(201, { sha: 'commit2' }),
      reply(200),
    );
    expect((await storage.replace(image(), null)).commit).toBe('commit2');
    expect(calls[10]?.body).toMatchObject({ parents: ['head2'] });
    expect(calls[8]?.body).toBeUndefined();
  });

  it('borrar un archivo que no existe da 404', async () => {
    const { storage, calls } = setup(reply(404));
    await expect(storage.delete('public/media/docs/rider-v1.pdf')).rejects.toMatchObject({
      status: 404,
    });
    expect(calls).toHaveLength(1);
  });

  it('exige token, repositorio y rama válidos', () => {
    const base = { token: TOKEN, repo: 'a49/web', branch: 'main' };
    expect(() => new GitHubRepoStorage({ ...base, token: '' })).toThrow();
    expect(() => new GitHubRepoStorage({ ...base, repo: 'a49' })).toThrow();
    expect(() => new GitHubRepoStorage({ ...base, repo: 'a49/web/../x' })).toThrow();
    expect(() => new GitHubRepoStorage({ ...base, branch: '' })).toThrow();
  });
});

describe('getStorageAdapter', () => {
  afterEach(() => setStorageAdapter(undefined));

  it('se puede sustituir por el almacén en memoria', () => {
    const memory = new MemoryStorage();
    setStorageAdapter(memory);
    expect(getStorageAdapter()).toBe(memory);
  });
});
