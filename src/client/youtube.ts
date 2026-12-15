const YOUTUBE_ID_RE = /^[A-Za-z0-9_-]{11}$/;

/** Construye la URL de inserción sin cookies de YouTube, o `undefined` si el id no es válido. */
export function buildYoutubeEmbedUrl(id: string): string | undefined {
  if (!YOUTUBE_ID_RE.test(id)) return undefined;
  return `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0`;
}

/** Miniatura estándar de respaldo cuando un vídeo antiguo no tiene `maxresdefault.jpg`. */
export function youtubeThumbnailFallbackUrl(id: string): string | undefined {
  if (!YOUTUBE_ID_RE.test(id)) return undefined;
  return `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
}

/**
 * Carga bajo demanda del reproductor de YouTube (`youtube-nocookie.com`): hasta que el usuario no
 * pulsa el botón, la web no descarga scripts ni establece cookies de terceros. Sin JS, el enlace
 * abre el vídeo en YouTube.
 */
export function initYouTubeEmbeds(root: ParentNode = document): void {
  for (const thumb of root.querySelectorAll<HTMLImageElement>('img[data-yt-thumb]')) {
    if (thumb.dataset.ytThumbBound === '1') continue;
    thumb.dataset.ytThumbBound = '1';
    const fallback = youtubeThumbnailFallbackUrl(thumb.dataset.ytThumb ?? '');
    if (!fallback) continue;

    const applyFallback = () => {
      if (thumb.dataset.ytFallbackApplied === '1') return;
      thumb.dataset.ytFallbackApplied = '1';
      thumb.src = fallback;
    };

    if (thumb.complete && thumb.naturalWidth <= 120) {
      applyFallback();
    } else {
      thumb.addEventListener('error', applyFallback, { once: true });
      thumb.addEventListener(
        'load',
        () => {
          if (thumb.naturalWidth <= 120) applyFallback();
        },
        { once: true },
      );
    }
  }

  for (const trigger of root.querySelectorAll<HTMLAnchorElement>('a[data-yt-id]')) {
    if (trigger.dataset.ytBound === '1') continue;
    trigger.dataset.ytBound = '1';

    trigger.addEventListener('click', (event) => {
      const embedUrl = buildYoutubeEmbedUrl(trigger.dataset.ytId ?? '');
      if (!embedUrl) return;
      event.preventDefault();

      const iframe = document.createElement('iframe');
      iframe.className = 'yt-frame';
      iframe.src = embedUrl;
      iframe.title = trigger.dataset.ytTitle || 'Vídeo de YouTube';
      iframe.allow =
        'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share';
      iframe.allowFullscreen = true;
      iframe.referrerPolicy = 'strict-origin-when-cross-origin';

      const box = trigger.closest('.yt-box');
      if (box) {
        for (const mediaEl of box.querySelectorAll('picture, img')) {
          mediaEl.remove();
        }
      }
      trigger.replaceWith(iframe);
      iframe.focus();
    });
  }
}
