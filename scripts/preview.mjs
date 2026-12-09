// Vista previa local de la parte estática del build (`npm run preview`, e2e y Lighthouse CI).
// Aplica las cabeceras de `vercel.json` (CSP, HSTS…), para que las pruebas vean las de producción.
//
// `astro preview` no funciona con el adaptador de Vercel en cuanto hay rutas bajo demanda
// (`/api/*`, WP3). Este servidor sirve `.vercel/output/static`, que es exactamente lo que Vercel
// publica para las páginas prerenderizadas. Las funciones (`/api`, `/admin`) no se ejecutan
// aquí: responden 404, igual que en producción con `BACKEND_ENABLED=false`. El backend se prueba
// con Vitest.
//
//     npm run build && npm run preview -- --port 4400
import { createReadStream } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join, resolve, sep } from 'node:path';
import { parseArgs } from 'node:util';
import { createBrotliCompress, createGzip } from 'node:zlib';

const ROOT = resolve('.vercel/output/static');

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.ics': 'text/calendar; charset=utf-8',
  '.pdf': 'application/pdf',
};

const COMPRESSIBLE = new Set([
  '.html',
  '.css',
  '.js',
  '.mjs',
  '.json',
  '.xml',
  '.txt',
  '.svg',
  '.ics',
  '.webmanifest',
]);

/**
 * Cabeceras de `vercel.json`. Sus `source` son expresiones sencillas (`/(.*)`, `/fonts/(.*)`), que
 * aquí se leen como expresiones regulares completas; si una ruta casa con varias, gana la última.
 */
const HEADER_RULES = (JSON.parse(await readFile('vercel.json', 'utf8')).headers ?? []).map(
  ({ source, headers }) => ({
    pattern: new RegExp(`^${source}$`),
    headers: Object.fromEntries(headers.map(({ key, value }) => [key, value])),
  }),
);

function vercelHeaders(pathname) {
  return Object.assign(
    {},
    ...HEADER_RULES.filter(({ pattern }) => pattern.test(pathname)).map(({ headers }) => headers),
  );
}

const { values } = parseArgs({
  options: {
    port: { type: 'string', default: '4321' },
    host: { type: 'string', default: 'localhost' },
  },
});

async function isFile(path) {
  try {
    return (await stat(path)).isFile();
  } catch {
    return false;
  }
}

/** Archivo para la ruta pedida (`/x/` → `/x/index.html`, `/x` → `/x.html` o `/x/index.html`). */
async function resolveFile(pathname) {
  let decoded;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    return null;
  }
  if (decoded.includes('\0')) return null;
  const base = resolve(join(ROOT, decoded));
  if (base !== ROOT && !base.startsWith(ROOT + sep)) return null;
  const candidates = decoded.endsWith('/')
    ? [join(base, 'index.html')]
    : [base, `${base}.html`, join(base, 'index.html')];
  for (const candidate of candidates) {
    if (await isFile(candidate)) return candidate;
  }
  return null;
}

function encodingFor(ext, acceptEncoding) {
  if (!COMPRESSIBLE.has(ext)) return null;
  if (/\bbr\b/.test(acceptEncoding)) return 'br';
  if (/\bgzip\b/.test(acceptEncoding)) return 'gzip';
  return null;
}

function send(request, response, method, status, file, pathname) {
  const ext = extname(file).toLowerCase();
  const encoding = encodingFor(ext, String(request.headers['accept-encoding'] ?? ''));
  response.writeHead(status, {
    ...vercelHeaders(pathname),
    'Content-Type': TYPES[ext] ?? 'application/octet-stream',
    ...(encoding ? { 'Content-Encoding': encoding, Vary: 'Accept-Encoding' } : {}),
  });
  if (method === 'HEAD') {
    response.end();
    return;
  }
  const stream = createReadStream(file);
  if (encoding === 'br') stream.pipe(createBrotliCompress()).pipe(response);
  else if (encoding === 'gzip') stream.pipe(createGzip()).pipe(response);
  else stream.pipe(response);
}

if (!(await isFile(join(ROOT, 'index.html')))) {
  console.error('No hay build: ejecuta antes `npm run build`.');
  process.exit(1);
}

const server = createServer(async (request, response) => {
  const method = request.method ?? 'GET';
  if (method !== 'GET' && method !== 'HEAD') {
    response.writeHead(405, { Allow: 'GET, HEAD' }).end();
    return;
  }
  const { pathname } = new URL(request.url ?? '/', 'http://localhost');
  const file = await resolveFile(pathname);
  if (file) return send(request, response, method, 200, file, pathname);
  const notFoundPage = join(ROOT, '404.html');
  if (await isFile(notFoundPage))
    return send(request, response, method, 404, notFoundPage, pathname);
  response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Not Found');
});

server.listen(Number(values.port), values.host, () => {
  console.info(`Vista previa estática en http://${values.host}:${values.port}/`);
});
