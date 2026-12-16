// Revisión de seguridad de la web publicada (la lanza cada semana `.github/workflows/seguridad.yml`).
//
// Solo hace peticiones normales, pocas (unas 45) y espaciadas: nada de fuerza bruta ni pruebas de
// carga, que Vercel no permite y que su cortafuegos corta con una verificación (cabecera
// `x-vercel-mitigated`). Si el cortafuegos la frena, la revisión no saca conclusiones.
//
// Comprueba lo que las pruebas de `src/core/security` no pueden ver porque depende de Vercel:
// cabeceras de seguridad, CSP real, archivos internos expuestos, cookies en la web pública, que el
// panel y la tarea diaria piden credenciales y que los formularios públicos siguen apagados.
//
//     node scripts/revision-seguridad.mjs https://whatthea49.vercel.app
//
// Termina con código 1 si algo falla y con código 2 si el cortafuegos de Vercel no la deja
// terminar. Si existe GITHUB_STEP_SUMMARY, escribe ahí el resultado.
import { appendFile } from 'node:fs/promises';

const base = new URL(process.argv[2] ?? 'https://whatthea49.vercel.app');
const EVIL = 'https://malvado.example';
const PUBLIC_PAGES = ['/', '/banda/', '/conciertos/', '/prensa/', '/epk/'];
const PANEL_PAGES = ['/admin/login'];
// Archivos que existen en el repositorio y nunca deben servirse.
const INTERNAL_FILES = [
  '/.env',
  '/.env.local',
  '/.git/config',
  '/.git/HEAD',
  '/.vercel/project.json',
  '/package.json',
  '/package-lock.json',
  '/vercel.json',
  '/astro.config.ts',
  '/drizzle.config.ts',
  '/src/middleware.ts',
  '/src/core/env.ts',
  '/scripts/admin-bootstrap.ts',
  '/node_modules/.package-lock.json',
];
const FORMS_OFF = ['/api/contact', '/api/booking', '/api/newsletter', '/api/altcha/challenge'];

const PAUSE_MS = 400;
const results = [];
let mitigated = 0;
const check = (area, name, pass, detail = '') => results.push({ area, name, pass, detail });

async function get(path, init = {}) {
  const url = new URL(path, base);
  await new Promise((done) => setTimeout(done, PAUSE_MS));
  const res = await fetch(url, { redirect: 'manual', ...init });
  const body = await res.text();
  if (res.headers.get('x-vercel-mitigated')) mitigated += 1;
  return { res, body, url };
}

/** Sigue redirecciones dentro de la misma web y devuelve la respuesta final. */
async function follow(path, init = {}, hops = 5) {
  let current = await get(path, init);
  for (let i = 0; i < hops && [301, 302, 307, 308].includes(current.res.status); i += 1) {
    const next = new URL(current.res.headers.get('location') ?? '/', current.url);
    if (next.origin !== base.origin) break;
    current = await get(next.pathname + next.search, init);
  }
  return current;
}

/** CSP efectiva de una página: la de la cabecera y la del `<meta>`, si las hay. */
function policies(res, body) {
  const list = [];
  const header = res.headers.get('content-security-policy');
  if (header) list.push(header);
  const meta = /<meta http-equiv="content-security-policy" content="([^"]+)"/i.exec(body);
  if (meta?.[1]) list.push(meta[1].replaceAll('&#39;', "'"));
  return list;
}

/** `script-src` es estricta si alguna política la limita sin `unsafe-inline` ni `unsafe-eval`. */
function strictScripts(list) {
  return list.some((policy) => {
    const directive = policy
      .split(';')
      .map((d) => d.trim())
      .find((d) => d.startsWith('script-src ') || d === 'script-src');
    return (
      directive !== undefined &&
      !directive.includes("'unsafe-inline'") &&
      !directive.includes("'unsafe-eval'") &&
      !/\s(\*|https?:|data:)(\s|$)/.test(directive)
    );
  });
}

function securityHeaders(area, path, res) {
  const h = (name) => res.headers.get(name) ?? '';
  check(
    area,
    `${path}: HSTS de al menos un año`,
    /max-age=(\d+)/.test(h('strict-transport-security')) &&
      Number(/max-age=(\d+)/.exec(h('strict-transport-security'))?.[1]) >= 31536000,
    h('strict-transport-security'),
  );
  check(area, `${path}: X-Content-Type-Options nosniff`, h('x-content-type-options') === 'nosniff');
  check(
    area,
    `${path}: no se puede meter en un iframe de otra web`,
    h('x-frame-options') === 'DENY' || /frame-ancestors 'none'/.test(h('content-security-policy')),
  );
  check(
    area,
    `${path}: Referrer-Policy`,
    /strict-origin|no-referrer|same-origin/.test(h('referrer-policy')),
    h('referrer-policy'),
  );
  check(
    area,
    `${path}: sin cookies`,
    !res.headers.get('set-cookie'),
    res.headers.get('set-cookie') ?? '',
  );
}

async function main() {
  // 1. Páginas públicas y del panel: cabeceras, CSP estricta y nada de correos en el HTML.
  for (const path of [...PUBLIC_PAGES, ...PANEL_PAGES]) {
    const area = PANEL_PAGES.includes(path) ? 'Panel' : 'Web pública';
    const { res, body } = await follow(path);
    check(area, `${path}: responde 200`, res.status === 200, String(res.status));
    if (res.status !== 200) continue;
    securityHeaders(area, path, res);
    const list = policies(res, body);
    check(area, `${path}: CSP con scripts estrictos (sin 'unsafe-inline')`, strictScripts(list));
    check(
      area,
      `${path}: CSP con object-src 'none' y base-uri`,
      list.some((p) => p.includes("object-src 'none'") && p.includes('base-uri')),
    );
    const emails = body.match(/[\w.+-]+@[\w-]+\.[a-z]{2,}(?:\.[a-z]{2,})?/gi) ?? [];
    check(
      area,
      `${path}: ningún correo electrónico en el HTML`,
      emails.length === 0,
      emails.join(', '),
    );
    const maps = /sourceMappingURL=/.test(body);
    check(area, `${path}: sin mapas de código fuente`, !maps);
  }

  // 2. Los scripts publicados no enlazan su código fuente.
  const home = await follow('/');
  const scripts = [...home.body.matchAll(/<script[^>]+src="(\/_astro\/[^"]+\.js)"/g)].map(
    (m) => m[1],
  );
  for (const src of scripts.slice(0, 3)) {
    const map = await get(`${src}.map`);
    check('Web pública', `${src}.map no se sirve`, map.res.status !== 200, String(map.res.status));
  }

  // 3. Archivos internos del proyecto.
  for (const path of INTERNAL_FILES) {
    const { res, body } = await follow(path);
    const leaked = res.status === 200 && !/<html/i.test(body);
    check('Archivos internos', `${path} no se sirve`, !leaked, `${res.status}`);
  }

  // 4. HTTP sin cifrar redirige a HTTPS.
  const plain = await fetch(`http://${base.host}/`, { redirect: 'manual' });
  check(
    'Web pública',
    'http:// redirige a https://',
    [301, 308].includes(plain.status) &&
      (plain.headers.get('location') ?? '').startsWith('https://'),
    `${plain.status} ${plain.headers.get('location') ?? ''}`,
  );

  // 5. Panel y API: piden sesión, rechazan otras webs y no abren CORS.
  for (const path of ['/api/admin/users', '/api/admin/audit', '/api/account/sessions']) {
    const { res, body } = await get(path, { headers: { origin: EVIL } });
    check('API', `${path} sin sesión responde 401`, res.status === 401, String(res.status));
    check(
      'API',
      `${path} no da permiso a otras webs (CORS)`,
      !res.headers.get('access-control-allow-origin') &&
        !res.headers.get('access-control-allow-credentials'),
      res.headers.get('access-control-allow-origin') ?? '',
    );
    check(
      'API',
      `${path} no se guarda en caché`,
      (res.headers.get('cache-control') ?? '').includes('no-store'),
    );
    check(
      'API',
      `${path} no enseña detalles internos`,
      !/at \w+ \(|node_modules|stack/i.test(body),
      body.slice(0, 120),
    );
  }
  {
    const { res } = await get('/api/admin/modules', {
      method: 'PATCH',
      headers: { origin: EVIL, 'sec-fetch-site': 'cross-site', 'content-type': 'application/json' },
      body: '{}',
    });
    check(
      'API',
      'una petición desde otra web que modifica datos responde 403',
      res.status === 403,
      String(res.status),
    );
  }
  {
    const { res } = await get('/api/cron/daily');
    check('API', 'la tarea diaria sin clave responde 401', res.status === 401, String(res.status));
  }
  {
    const { res, body } = await get('/api/auth/login', {
      method: 'POST',
      headers: {
        origin: base.origin,
        'sec-fetch-site': 'same-origin',
        'content-type': 'application/json',
      },
      body: '{"email":',
    });
    check(
      'API',
      'un JSON roto no provoca un error 500',
      res.status >= 400 && res.status < 500,
      String(res.status),
    );
    check(
      'API',
      'el error no enseña detalles internos',
      !/at \w+ \(|node_modules|stack|SyntaxError/i.test(body),
      body.slice(0, 120),
    );
  }
  for (const path of FORMS_OFF) {
    const { res } = await get(path);
    check(
      'Formularios públicos',
      `${path} sigue apagado (404)`,
      res.status === 404,
      String(res.status),
    );
  }

  // Resultado
  const failed = results.filter((r) => !r.pass);
  const lines = [
    `## Revisión de seguridad de ${base.origin}`,
    '',
    mitigated > 0
      ? `**Sin conclusión:** el cortafuegos de Vercel frenó ${mitigated} peticiones con una verificación. Vuelve a lanzar la revisión más tarde.`
      : failed.length === 0
        ? `Todo correcto: ${results.length} comprobaciones.`
        : `**${failed.length} de ${results.length} comprobaciones fallan.**`,
    '',
    '| Área | Comprobación | Resultado | Detalle |',
    '| --- | --- | --- | --- |',
    ...results.map(
      (r) =>
        `| ${r.area} | ${r.name.replaceAll('|', '\\|')} | ${r.pass ? 'bien' : '**FALLA**'} | ${String(r.detail).replaceAll('|', '\\|').slice(0, 120)} |`,
    ),
  ];
  console.log(lines.join('\n'));
  if (process.env.GITHUB_STEP_SUMMARY) {
    await appendFile(process.env.GITHUB_STEP_SUMMARY, `${lines.join('\n')}\n`);
  }
  process.exitCode = mitigated > 0 ? 2 : failed.length === 0 ? 0 : 1;
}

await main();
