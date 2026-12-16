import type { APIContext, APIRoute, MiddlewareHandler } from 'astro';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { getAuthRuntime } from '@core/auth';
import { sessionLoader } from '@core/auth/middleware';
import { SESSION_COOKIE_NAME } from '@core/auth/sessions';
import {
  acceptInviteFlow,
  currentTotp,
  installPanelRuntime,
  uninstallPanelRuntime,
} from '@core/auth/testing';
import type { Database } from '@core/db/client';
import { createTestDatabase, type TestDatabase } from '@core/db/testing';
import {
  backendGate,
  noStoreForBackend,
  originCheck,
  publicFormsGate,
} from '@core/http/backendGate';
import { bootstrapAdmin } from '../../../scripts/admin-bootstrap';

/**
 * Simulación de ataques contra la API (revisión de seguridad del 2026-12-16).
 *
 * Cada petición pasa por el mismo middleware que en producción (mismo orden que
 * `src/middleware.ts`, con el panel encendido y los formularios públicos apagados, como hoy en
 * Vercel) y por la ruta real de `src/pages/api`, sobre un Postgres en memoria (PGlite). Las rutas
 * se descubren solas: una ruta nueva del panel entra en los ataques sin tocar este archivo.
 *
 * Lo que este archivo no puede cubrir (la IP real que pone Vercel, las cabeceras de
 * `vercel.json`) lo comprueba la revisión semanal contra la web publicada.
 */

let t: TestDatabase;

vi.mock('@core/db', () => ({
  isDatabaseConfigured: () => true,
  getDb: (): Database => t.db,
}));

// ---------------------------------------------------------------------------------------------
// Enrutador: las rutas reales de la API, descubiertas por su archivo
// ---------------------------------------------------------------------------------------------

type RouteModule = Partial<Record<'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE', APIRoute>>;
const METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'] as const;

const modules = import.meta.glob<RouteModule>(['../../pages/api/**/*.ts', '!**/*.test.ts'], {
  eager: true,
});

interface Route {
  file: string;
  pattern: string;
  segments: string[];
  dynamic: number;
  module: RouteModule;
}

const ROUTES: Route[] = Object.entries(modules)
  .map(([file, module]) => {
    const pattern = file
      .replace('../../pages', '')
      .replace(/\.ts$/, '')
      .replace(/\/index$/, '');
    const segments = pattern.split('/').filter(Boolean);
    return {
      file,
      pattern,
      segments,
      dynamic: segments.filter((s) => s.startsWith('[')).length,
      module,
    };
  })
  // Como Astro: a igual longitud gana la ruta con menos segmentos dinámicos.
  .sort((a, b) => a.dynamic - b.dynamic);

function match(pathname: string): { route: Route; params: Record<string, string> } | null {
  const parts = pathname.split('/').filter(Boolean);
  for (const route of ROUTES) {
    if (route.segments.length !== parts.length) continue;
    const params: Record<string, string> = {};
    const ok = route.segments.every((seg, i) => {
      const part = parts[i] ?? '';
      if (seg.startsWith('[')) {
        params[seg.slice(1, -1)] = decodeURIComponent(part);
        return true;
      }
      return seg === part;
    });
    if (ok) return { route, params };
  }
  return null;
}

/** Una URL de ejemplo para cada ruta (los segmentos dinámicos con valores verosímiles). */
function samplePath(route: Route): string {
  const sample: Record<string, string> = {
    '[module]': 'concerts',
    '[id]': 'no-existe',
    '[index]': '0',
  };
  return '/' + route.segments.map((s) => sample[s] ?? s).join('/');
}

const isProtected = (pattern: string) =>
  pattern.startsWith('/api/admin') || pattern.startsWith('/api/account');

const PROTECTED: { method: (typeof METHODS)[number]; path: string; route: Route }[] = ROUTES.filter(
  (r) => isProtected(r.pattern),
).flatMap((route) =>
  METHODS.filter((m) => route.module[m]).map((method) => ({
    method,
    path: samplePath(route),
    route,
  })),
);

// ---------------------------------------------------------------------------------------------
// Cliente del atacante: middleware de producción + ruta real
// ---------------------------------------------------------------------------------------------

const ORIGIN = 'https://a49.test';
const EVIL = 'https://malvado.example';

const MIDDLEWARE: MiddlewareHandler[] = [
  noStoreForBackend(),
  backendGate(() => true),
  publicFormsGate(() => false),
  originCheck(),
  sessionLoader((token, now) => getAuthRuntime().sessions.resolve(token, now)),
];

interface Attack {
  method?: string;
  cookie?: string;
  csrf?: string;
  body?: unknown;
  rawBody?: BodyInit;
  contentType?: string;
  formData?: FormData;
  /** `null`: sin cabecera Origin (cliente que no es navegador). */
  origin?: string | null;
  secFetchSite?: string | null;
  ip?: string;
  headers?: Record<string, string>;
}

async function send(path: string, attack: Attack = {}): Promise<Response> {
  const method = attack.method ?? 'GET';
  const headers = new Headers(attack.headers);
  if (attack.cookie) headers.set('cookie', `${SESSION_COOKIE_NAME}=${attack.cookie}`);
  if (attack.csrf) headers.set('X-CSRF-Token', attack.csrf);
  if (method !== 'GET' && attack.origin !== null) headers.set('origin', attack.origin ?? ORIGIN);
  if (method !== 'GET' && attack.secFetchSite !== null) {
    headers.set('sec-fetch-site', attack.secFetchSite ?? 'same-origin');
  }
  let body: BodyInit | undefined = attack.rawBody;
  if (attack.formData) body = attack.formData;
  else if (attack.body !== undefined) {
    headers.set('content-type', 'application/json');
    body = JSON.stringify(attack.body);
  }
  if (attack.contentType) headers.set('content-type', attack.contentType);

  const url = new URL(`${ORIGIN}${path}`);
  const request = new Request(url, { method, headers, ...(body ? { body } : {}) });
  const found = match(url.pathname);
  const context = {
    request,
    url,
    params: found?.params ?? {},
    locals: {},
    isPrerendered: false,
    clientAddress: attack.ip ?? '203.0.113.50',
    redirect: (to: string, status = 302) =>
      new Response(null, { status, headers: { location: to } }),
  } as unknown as APIContext;

  const handler = found?.route.module[method as (typeof METHODS)[number]];
  const endpoint = async () =>
    handler ? handler(context) : new Response(null, { status: found ? 405 : 404 });

  const run = (i: number): Promise<Response> => {
    const mw = MIDDLEWARE[i];
    if (!mw) return Promise.resolve(endpoint());
    return Promise.resolve(mw(context, () => run(i + 1)) as Promise<Response>);
  };
  return run(0);
}

// ---------------------------------------------------------------------------------------------
// Cuentas de la simulación
// ---------------------------------------------------------------------------------------------

interface Account {
  id: string;
  email: string;
  password: string;
  cookie: string;
  csrf: string;
  totpSecret: string;
}

async function createAdmin(): Promise<Account> {
  const email = 'admin@a49.test';
  const password = 'clave-admin-simulacion-2026';
  const boot = await bootstrapAdmin(t.db, { email, name: 'Admin' });
  const session = await acceptInviteFlow(boot.token, password, email);
  return {
    id: session.user.id,
    email,
    password,
    cookie: session.cookie,
    csrf: session.csrf_token,
    totpSecret: session.totpSecret,
  };
}

async function createEditor(admin: Account): Promise<Account> {
  const email = 'editor@a49.test';
  const password = 'clave-editor-simulacion-2026';
  const res = await send('/api/admin/users', {
    method: 'POST',
    cookie: admin.cookie,
    csrf: admin.csrf,
    body: { email, name: 'Editor', role: 'editor' },
  });
  expect(res.status).toBe(201);
  const { invitation } = (await res.json()) as { invitation: { invite_url: string } };
  const token = new URL(invitation.invite_url).searchParams.get('token') ?? '';
  const session = await acceptInviteFlow(token, password, email);
  return {
    id: session.user.id,
    email,
    password,
    cookie: session.cookie,
    csrf: session.csrf_token,
    totpSecret: session.totpSecret,
  };
}

function sessionCookie(res: Response): string {
  const raw = res.headers.get('Set-Cookie') ?? '';
  return raw.split(';')[0]?.slice(`${SESSION_COOKIE_NAME}=`.length) ?? '';
}

/** Inicia sesión solo con la contraseña: queda una sesión a medias, sin el segundo paso. */
async function passwordOnly(account: Account, ip = '203.0.113.60') {
  const res = await send('/api/auth/login', {
    method: 'POST',
    ip,
    body: { email: account.email, password: account.password },
  });
  expect(res.status).toBe(200);
  const { csrf_token } = (await res.json()) as { csrf_token: string };
  return { cookie: sessionCookie(res), csrf: csrf_token };
}

const ok = (status: number) => status >= 200 && status < 300;

const text = (value: string) => new TextEncoder().encode(value);
/** Cabecera mínima de un JPEG: basta para la comprobación por contenido del almacén. */
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 1]);

/** Sube un archivo con todos los datos que pide el formulario, para llegar a mirar el contenido. */
async function uploadFile(
  admin: Account,
  name: string,
  bytes: Uint8Array<ArrayBuffer>,
  type: string,
) {
  const form = new FormData();
  const image = type.startsWith('image/');
  form.set('kind', image ? 'image' : 'document');
  if (image) {
    form.set('width', '800');
    form.set('height', '600');
    form.set('alt_es', 'Prueba');
  } else {
    form.set('name', 'Documento');
  }
  form.set('file', new File([bytes], name, { type }));
  return send('/api/admin/media', {
    method: 'POST',
    cookie: admin.cookie,
    csrf: admin.csrf,
    formData: form,
  });
}

beforeAll(async () => {
  t = await createTestDatabase();
});
afterAll(() => t.close());
beforeEach(async () => {
  await t.reset();
  installPanelRuntime(() => t.db);
});
afterEach(() => uninstallPanelRuntime());

// ---------------------------------------------------------------------------------------------
// Ataques
// ---------------------------------------------------------------------------------------------

describe('simulación de ataques · inventario', () => {
  it('descubre las rutas del panel (si esto falla, el enrutador de la simulación se rompió)', () => {
    expect(PROTECTED.length).toBeGreaterThanOrEqual(35);
    expect(PROTECTED.map((p) => `${p.method} ${p.route.pattern}`)).toContain(
      'DELETE /api/admin/users/[id]',
    );
  });
});

describe('ataque 1 · entrar al panel sin sesión', () => {
  it.each(PROTECTED.map((p) => [`${p.method} ${p.route.pattern}`, p] as const))(
    '%s responde 401',
    async (_, { method, path }) => {
      const res = await send(path, { method, body: method === 'GET' ? undefined : {} });
      expect(res.status).toBe(401);
      expect(res.headers.get('cache-control')).toContain('no-store');
    },
  );

  it('una cookie inventada o manipulada tampoco entra', async () => {
    const admin = await createAdmin();
    const forged = [
      'a'.repeat(43),
      `${admin.cookie}x`,
      admin.cookie.slice(0, -1),
      "' or 1=1 --",
      '../../etc/passwd',
    ];
    for (const cookie of forged) {
      const res = await send('/api/admin/users', { cookie });
      expect(res.status, cookie).toBe(401);
    }
  });
});

describe('ataque 2 · saltarse el segundo factor (2FA)', () => {
  it('con solo la contraseña no se llega a ninguna ruta del panel', async () => {
    const admin = await createAdmin();
    const half = await passwordOnly(admin);
    for (const { method, path, route } of PROTECTED) {
      const res = await send(path, {
        method,
        cookie: half.cookie,
        csrf: half.csrf,
        body: method === 'GET' ? undefined : {},
      });
      expect(ok(res.status), `${method} ${route.pattern} → ${res.status}`).toBe(false);
      expect([401, 403], `${method} ${route.pattern}`).toContain(res.status);
    }
  });

  it('probar códigos al azar se corta antes de poder adivinar', async () => {
    const admin = await createAdmin();
    const half = await passwordOnly(admin);
    const statuses: number[] = [];
    for (let i = 0; i < 30; i += 1) {
      const res = await send('/api/auth/2fa', {
        method: 'POST',
        cookie: half.cookie,
        csrf: half.csrf,
        body: { code: String(100000 + i) },
      });
      statuses.push(res.status);
    }
    expect(statuses.filter(ok)).toEqual([]);
    // En algún momento deja de comprobar códigos (bloqueo o límite de peticiones).
    expect(statuses.some((s) => s === 429 || s === 423)).toBe(true);
  });
});

describe('ataque 3 · un editor que intenta hacer de admin', () => {
  const ADMIN_ONLY: [string, string, unknown?][] = [
    ['GET', '/api/admin/users'],
    ['POST', '/api/admin/users', { email: 'otro@a49.test', name: 'Otro', role: 'admin' }],
    ['GET', '/api/admin/audit'],
    ['PATCH', '/api/admin/modules', { concerts: { enabled: false } }],
    ['GET', '/api/admin/newsletter/export'],
    ['POST', '/api/admin/newsletter/send', {}],
    ['GET', '/api/admin/subscribers'],
    ['GET', '/api/admin/newsletter'],
  ];

  it.each(ADMIN_ONLY)('%s %s responde 403', async (method, path, body) => {
    const admin = await createAdmin();
    const editor = await createEditor(admin);
    const res = await send(path, { method, cookie: editor.cookie, csrf: editor.csrf, body });
    expect(res.status).toBe(403);
  });

  it('no puede subirse el rol ni tocar la cuenta del admin', async () => {
    const admin = await createAdmin();
    const editor = await createEditor(admin);
    const attempts: [string, string, unknown?][] = [
      ['PATCH', `/api/admin/users/${editor.id}`, { role: 'admin' }],
      ['DELETE', `/api/admin/users/${admin.id}`],
      ['POST', `/api/admin/users/${admin.id}/reset`, {}],
    ];
    for (const [method, path, body] of attempts) {
      const res = await send(path, { method, cookie: editor.cookie, csrf: editor.csrf, body });
      expect(res.status, `${method} ${path}`).toBe(403);
    }
    const me = await send('/api/admin/users', { cookie: admin.cookie });
    const { users } = (await me.json()) as { users: { id: string; role: string }[] };
    expect(users.find((u) => u.id === editor.id)?.role).toBe('editor');
  });

  it('no puede cerrar las sesiones de otra persona', async () => {
    const admin = await createAdmin();
    const editor = await createEditor(admin);
    const list = await send('/api/account/sessions', { cookie: admin.cookie });
    const { sessions } = (await list.json()) as { sessions: { id: string }[] };
    expect(sessions.length).toBeGreaterThan(0);
    for (const { id } of sessions) {
      const res = await send(`/api/account/sessions/${id}`, {
        method: 'DELETE',
        cookie: editor.cookie,
        csrf: editor.csrf,
      });
      expect(ok(res.status), `sesión ${id} → ${res.status}`).toBe(false);
    }
    const still = await send('/api/admin/users', { cookie: admin.cookie });
    expect(still.status).toBe(200);
  });

  it('ni el admin puede crear roles inventados ni colar campos de más', async () => {
    const admin = await createAdmin();
    const bodies = [
      { email: 'x@a49.test', name: 'X', role: 'superadmin' },
      { email: 'x@a49.test', name: 'X', role: 'editor', email_verified_at: '2020-01-01' },
      JSON.parse('{"email":"x@a49.test","name":"X","role":"editor","__proto__":{"role":"admin"}}'),
    ];
    for (const body of bodies) {
      const res = await send('/api/admin/users', {
        method: 'POST',
        cookie: admin.cookie,
        csrf: admin.csrf,
        body,
      });
      expect(res.status, JSON.stringify(body)).toBe(400);
    }
  });
});

describe('ataque 4 · hacer que el navegador del admin actúe desde otra web (CSRF)', () => {
  const MUTATIONS = PROTECTED.filter((p) => p.method !== 'GET');

  it.each(MUTATIONS.map((p) => [`${p.method} ${p.route.pattern}`, p] as const))(
    '%s sin token CSRF ni origen propio no hace nada',
    async (_, { method, path }) => {
      const admin = await createAdmin();
      // a) desde otra web, aunque el navegador mande la cookie
      const crossSite = await send(path, {
        method,
        cookie: admin.cookie,
        csrf: admin.csrf,
        origin: EVIL,
        secFetchSite: 'cross-site',
        body: {},
      });
      expect(crossSite.status).toBe(403);
      // b) desde la propia web pero sin el token CSRF
      const noToken = await send(path, { method, cookie: admin.cookie, body: {} });
      expect(ok(noToken.status)).toBe(false);
      expect([401, 403]).toContain(noToken.status);
    },
  );

  it('el token CSRF de otra sesión no vale', async () => {
    const admin = await createAdmin();
    const editor = await createEditor(admin);
    const res = await send('/api/admin/modules', {
      method: 'PATCH',
      cookie: admin.cookie,
      csrf: editor.csrf,
      body: { concerts: { enabled: false } },
    });
    expect(res.status).toBe(403);
  });

  it('un formulario de otra web (text/plain, sin Origin pero con Sec-Fetch-Site) se rechaza', async () => {
    const admin = await createAdmin();
    const res = await send('/api/auth/logout', {
      method: 'POST',
      cookie: admin.cookie,
      origin: null,
      secFetchSite: 'cross-site',
      rawBody: 'x=1',
      contentType: 'text/plain',
    });
    expect(res.status).toBe(403);
  });
});

describe('ataque 5 · adivinar la contraseña (fuerza bruta) y averiguar qué correos existen', () => {
  it('correo inexistente y contraseña errónea dan la misma respuesta', async () => {
    const admin = await createAdmin();
    const a = await send('/api/auth/login', {
      method: 'POST',
      ip: '198.51.100.1',
      body: { email: 'nadie@a49.test', password: 'clave-cualquiera-2026' },
    });
    const b = await send('/api/auth/login', {
      method: 'POST',
      ip: '198.51.100.2',
      body: { email: admin.email, password: 'clave-cualquiera-2026' },
    });
    expect(a.status).toBe(b.status);
    expect(await a.text()).toBe(await b.text());
  });

  it('cambiar de IP en cada intento no evita el bloqueo de la cuenta', async () => {
    const admin = await createAdmin();
    for (let i = 0; i < 12; i += 1) {
      await send('/api/auth/login', {
        method: 'POST',
        ip: `198.51.100.${10 + i}`,
        body: { email: admin.email, password: `intento-equivocado-${i}-2026` },
      });
    }
    // Con la contraseña buena, la cuenta sigue bloqueada un rato: no se abre sesión.
    const res = await send('/api/auth/login', {
      method: 'POST',
      ip: '198.51.100.99',
      body: { email: admin.email, password: admin.password },
    });
    expect(ok(res.status)).toBe(false);
  });

  it('desde una misma IP se corta con 429', async () => {
    await createAdmin();
    const statuses: number[] = [];
    for (let i = 0; i < 40; i += 1) {
      const res = await send('/api/auth/login', {
        method: 'POST',
        ip: '198.51.100.200',
        body: { email: `prueba${i}@a49.test`, password: 'clave-cualquiera-2026' },
      });
      statuses.push(res.status);
    }
    expect(statuses).toContain(429);
  });
});

describe('ataque 6 · reutilizar enlaces y sesiones viejas', () => {
  it('una sesión cerrada no vuelve a servir', async () => {
    const admin = await createAdmin();
    const out = await send('/api/auth/logout', {
      method: 'POST',
      cookie: admin.cookie,
      csrf: admin.csrf,
    });
    expect(ok(out.status) || out.status === 303).toBe(true);
    const res = await send('/api/admin/users', { cookie: admin.cookie });
    expect(res.status).toBe(401);
  });

  it('un enlace de invitación solo vale una vez', async () => {
    const boot = await bootstrapAdmin(t.db, { email: 'admin@a49.test', name: 'Admin' });
    await acceptInviteFlow(boot.token, 'clave-admin-simulacion-2026', 'admin@a49.test');
    const res = await send('/api/auth/invite/accept', {
      method: 'POST',
      body: {
        token: boot.token,
        password: 'otra-clave-del-atacante-2026',
        totpSecret: 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP',
        totpCode: currentTotp('JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP'),
      },
    });
    expect(ok(res.status)).toBe(false);
  });

  it('la tarea diaria no se puede lanzar sin su clave', async () => {
    for (const authorization of [
      undefined,
      'Bearer ',
      'Bearer adivinada',
      'Basic YWRtaW46YWRtaW4=',
    ]) {
      const res = await send('/api/cron/daily', {
        headers: authorization ? { authorization } : {},
      });
      expect(ok(res.status), String(authorization)).toBe(false);
    }
  });
});

describe('ataque 7 · colar código en la web pública desde el panel (XSS)', () => {
  it('los enlaces solo aceptan https: ni javascript:, ni data:, ni http:', async () => {
    const admin = await createAdmin();
    const base = { outlet: 'Medio', title: 'Titular', status: 'draft', sort_order: 0 };
    const good = await send('/api/admin/press', {
      method: 'POST',
      cookie: admin.cookie,
      csrf: admin.csrf,
      body: { ...base, url: 'https://example.com/nota' },
    });
    expect(good.status).toBe(201);
    for (const url of [
      'javascript:alert(1)',
      'JaVaScRiPt:alert(1)',
      ' javascript:alert(1)',
      'data:text/html,<script>alert(1)</script>',
      'http://example.com',
      '//malvado.example',
      'vbscript:msgbox(1)',
    ]) {
      const res = await send('/api/admin/press', {
        method: 'POST',
        cookie: admin.cookie,
        csrf: admin.csrf,
        body: { ...base, url },
      });
      expect(res.status, url).toBe(400);
    }
  });

  it('la ruta de un archivo no se puede cambiar a mano (ni a otra web, ni a javascript:)', async () => {
    const admin = await createAdmin();
    const created = await uploadFile(admin, 'cartel.jpg', JPEG, 'image/jpeg');
    expect(created.status).toBe(201);
    const { item } = (await created.json()) as { item: { id: string; path: string } };
    for (const path of [
      'javascript:alert(1)',
      '//malvado.example/x.jpg',
      '/img/../../etc/passwd',
    ]) {
      const res = await send(`/api/admin/media/${item.id}`, {
        method: 'PATCH',
        cookie: admin.cookie,
        csrf: admin.csrf,
        body: { path },
      });
      expect(res.status, path).toBe(400);
    }
    const after = await send('/api/admin/media', { cookie: admin.cookie });
    expect(await after.text()).toContain(item.path);
  });
});

describe('ataque 8 · subir archivos peligrosos', () => {
  it.each([
    [
      'SVG con script',
      'logo.svg',
      text('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'),
      'image/svg+xml',
    ],
    [
      'HTML disfrazado de foto',
      'foto.jpg',
      text('<html><script>alert(1)</script></html>'),
      'image/jpeg',
    ],
    [
      'HTML con extensión de PDF',
      'rider.pdf',
      text('<html><body>hola</body></html>'),
      'application/pdf',
    ],
    [
      'ejecutable',
      'cartel.exe',
      new Uint8Array([0x4d, 0x5a, 0x90, 0x00]),
      'application/octet-stream',
    ],
    ['ruta con ..', '../../vercel.json', JPEG, 'image/jpeg'],
    ['nombre con barra', 'src/pages/index.astro', JPEG, 'image/jpeg'],
  ])('%s se rechaza o se guarda con nombre seguro', async (_, name, bytes, type) => {
    const admin = await createAdmin();
    const res = await uploadFile(admin, name, bytes, type);
    if (ok(res.status)) {
      const { item } = (await res.json()) as { item: { path: string; content_type: string } };
      expect(item.path).not.toContain('..');
      expect(item.path).toMatch(/\.(jpe?g|png|webp|avif|pdf)$/);
      expect(item.path).not.toMatch(/vercel\.json|index\.astro/);
    } else {
      expect([413, 415]).toContain(res.status);
    }
  });

  it('un cuerpo enorme se corta sin leerlo entero', async () => {
    const admin = await createAdmin();
    const res = await send('/api/admin/press', {
      method: 'POST',
      cookie: admin.cookie,
      csrf: admin.csrf,
      rawBody: 'x'.repeat(2 * 1024 * 1024),
      contentType: 'application/json',
    });
    expect(res.status).toBe(413);
  });
});

describe('ataque 9 · formularios públicos (hoy apagados en producción)', () => {
  it.each([
    ['POST', '/api/contact'],
    ['POST', '/api/booking'],
    ['POST', '/api/newsletter'],
    ['POST', '/api/newsletter/confirm'],
    ['POST', '/api/newsletter/unsubscribe'],
    ['GET', '/api/altcha/challenge'],
  ])('%s %s responde 404', async (method, path) => {
    const res = await send(path, { method, body: method === 'GET' ? undefined : {} });
    expect(res.status).toBe(404);
  });
});
