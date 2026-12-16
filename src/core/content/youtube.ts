const YOUTUBE_ID_PATTERN = /^[A-Za-z0-9_-]{11}$/;

const YOUTUBE_HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'youtu.be',
  'youtube-nocookie.com',
  'www.youtube-nocookie.com',
]);

export type TextSegment =
  { type: 'text'; text: string } | { type: 'youtube'; id: string; url: string };

/** Extrae el identificador de 11 caracteres de una URL HTTPS de YouTube, o `undefined`. */
export function parseYoutubeId(raw: string): string | undefined {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return undefined;
  }
  if (url.protocol !== 'https:') return undefined;

  const host = url.hostname.toLowerCase();
  if (!YOUTUBE_HOSTS.has(host)) return undefined;

  let candidate: string | null | undefined;
  if (host === 'youtu.be') {
    candidate = url.pathname.split('/').filter(Boolean)[0];
  } else if (url.pathname === '/watch') {
    candidate = url.searchParams.get('v');
  } else {
    candidate = /^\/(?:embed|shorts|live)\/([^/?#]+)/.exec(url.pathname)?.[1];
  }

  return candidate && YOUTUBE_ID_PATTERN.test(candidate) ? candidate : undefined;
}

/** URL pública canónica para ver un vídeo en YouTube (respaldo sin JS y `href` accesible). */
export function youtubeWatchUrl(id: string): string {
  if (!YOUTUBE_ID_PATTERN.test(id)) {
    throw new Error(`Identificador de YouTube no válido: "${id}"`);
  }
  return `https://www.youtube.com/watch?v=${id}`;
}

const START_PATTERN = /^(?:\d+|(?:\d+h)?(?:\d+m)?(?:\d+s)?)$/;

/**
 * Enlace limpio a un vídeo de YouTube: `watch?v=<id>` sin parámetros de seguimiento (`si`,
 * `feature`, `pp`, `utm_*`…). Conserva solo el minuto de inicio (`t` o `start`) si es válido.
 * Devuelve `undefined` si la URL no es de YouTube.
 */
export function cleanYoutubeUrl(raw: string): string | undefined {
  const id = parseYoutubeId(raw);
  if (!id) return undefined;
  const params = new URL(raw.trim()).searchParams;
  const start = params.get('t') ?? params.get('start');
  const watch = youtubeWatchUrl(id);
  return start && START_PATTERN.test(start) ? `${watch}&t=${start}` : watch;
}

/**
 * Divide un bloque de texto en fragmentos de texto y vídeos de YouTube cuando una línea entera
 * contiene únicamente una URL de YouTube válida. Si no hay ninguna, devuelve el texto intacto.
 */
export function splitTextWithYoutube(text: string): TextSegment[] {
  const lines = text.split(/\r?\n/);
  const segments: TextSegment[] = [];
  let buffer: string[] = [];

  const flush = () => {
    const joined = buffer.join('\n').trim();
    if (joined) segments.push({ type: 'text', text: joined });
    buffer = [];
  };

  let foundYoutube = false;
  for (const line of lines) {
    const id = parseYoutubeId(line);
    if (id) {
      foundYoutube = true;
      flush();
      segments.push({ type: 'youtube', id, url: cleanYoutubeUrl(line) ?? youtubeWatchUrl(id) });
    } else {
      buffer.push(line);
    }
  }

  if (!foundYoutube) return [{ type: 'text', text }];
  flush();
  return segments;
}
