import { useEffect, useMemo, useState } from 'preact/hooks';
import { adminRequest } from './api';
import { CONTENT_CHANGED_EVENT, errorTextFromCode, type PanelCommonTexts } from './clientText';
import { listMediaItems, mediaName, type MediaItem } from './mediaClient';
import MediaChooser, { MediaThumb } from './MediaChooser';
import type { GalleryTexts, MediaTexts } from './mediaTexts';

interface GalleryItem {
  id: string;
  gallery_id: string;
  media_id: string;
  position: number;
  caption: { es?: string; en?: string } | null;
}

interface Props {
  galleryId: string;
  csrfToken: string;
  common: PanelCommonTexts;
  texts: GalleryTexts;
  mediaTexts: MediaTexts;
}

/**
 * Fotos de una galería en el panel (CU-15): añadir de la biblioteca o subiendo una nueva, poner
 * pie de foto, cambiar el orden y quitarlas. El archivo sigue en la biblioteca al quitarlo.
 */
export default function GalleryPhotos({ galleryId, csrfToken, common, texts, mediaTexts }: Props) {
  const [items, setItems] = useState<GalleryItem[] | null>(null);
  const [library, setLibrary] = useState<Map<string, MediaItem>>(new Map());
  const [captions, setCaptions] = useState<Record<string, string>>({});
  const [choosing, setChoosing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const load = async () => {
    const [res, media] = await Promise.all([
      adminRequest<{ items: GalleryItem[] }>(
        `/api/admin/gallery-items?gallery=${encodeURIComponent(galleryId)}`,
      ),
      listMediaItems(),
    ]);
    if (media) setLibrary(new Map(media.map((m) => [m.id, m])));
    if (res.ok) {
      setItems(res.data.items);
      setCaptions(Object.fromEntries(res.data.items.map((i) => [i.id, i.caption?.es ?? ''])));
    } else {
      setItems([]);
      setMsg({ kind: 'err', text: errorTextFromCode(res.code, common) });
    }
  };

  useEffect(() => {
    void load();
  }, [galleryId]);

  const inGallery = useMemo(() => new Set((items ?? []).map((i) => i.media_id)), [items]);

  const done = (ok: boolean, code?: string) => {
    setBusy(false);
    if (ok) {
      window.dispatchEvent(new CustomEvent(CONTENT_CHANGED_EVENT));
      setMsg({ kind: 'ok', text: common.saved });
    } else {
      setMsg({ kind: 'err', text: errorTextFromCode(code ?? 'internal', common) });
    }
  };

  const add = async (media: MediaItem) => {
    setChoosing(false);
    setBusy(true);
    setLibrary((prev) => new Map(prev).set(media.id, media));
    const res = await adminRequest<{ item: GalleryItem }>('/api/admin/gallery-items', {
      method: 'POST',
      body: { gallery_id: galleryId, media_id: media.id },
      csrfToken,
    });
    if (res.ok) {
      setItems((prev) => [...(prev ?? []), res.data.item]);
      setCaptions((prev) => ({ ...prev, [res.data.item.id]: '' }));
    }
    done(res.ok, res.ok ? undefined : res.code);
  };

  const saveCaption = async (item: GalleryItem) => {
    const text = captions[item.id]?.trim() ?? '';
    if (text === (item.caption?.es ?? '')) return;
    setBusy(true);
    const res = await adminRequest<{ item: GalleryItem }>(
      `/api/admin/gallery-items/${encodeURIComponent(item.id)}`,
      {
        method: 'PATCH',
        body: { caption: text ? { ...item.caption, es: text } : null },
        csrfToken,
      },
    );
    if (res.ok) setItems((prev) => prev?.map((i) => (i.id === item.id ? res.data.item : i)) ?? []);
    done(res.ok, res.ok ? undefined : res.code);
  };

  const move = async (index: number, delta: -1 | 1) => {
    if (!items) return;
    const target = index + delta;
    if (target < 0 || target >= items.length) return;
    const next = [...items];
    const [moved] = next.splice(index, 1);
    if (!moved) return;
    next.splice(target, 0, moved);
    setItems(next);
    setBusy(true);
    const res = await adminRequest<{ items: GalleryItem[] }>('/api/admin/gallery-items/order', {
      method: 'POST',
      body: { gallery_id: galleryId, ids: next.map((i) => i.id) },
      csrfToken,
    });
    if (res.ok) setItems(res.data.items);
    else setItems(items);
    done(res.ok, res.ok ? undefined : res.code);
  };

  const remove = async (item: GalleryItem) => {
    setBusy(true);
    const res = await adminRequest(`/api/admin/gallery-items/${encodeURIComponent(item.id)}`, {
      method: 'DELETE',
      csrfToken,
    });
    if (res.ok) setItems((prev) => prev?.filter((i) => i.id !== item.id) ?? []);
    done(res.ok, res.ok ? undefined : res.code);
  };

  return (
    <section class="panel-card" aria-labelledby="gallery-photos-title">
      <div class="panel-dialog-head">
        <h2 id="gallery-photos-title">{texts.photosTitle}</h2>
        <button
          type="button"
          class="panel-btn"
          disabled={busy || items === null}
          onClick={() => setChoosing(true)}
        >
          {texts.addPhoto}
        </button>
      </div>
      {msg && (
        <p class={msg.kind === 'ok' ? 'panel-status-ok' : 'panel-alert'} role="status">
          {msg.text}
        </p>
      )}
      {items === null ? (
        <p class="panel-muted">{common.loading}</p>
      ) : items.length === 0 ? (
        <p class="panel-muted">{common.empty}</p>
      ) : (
        <ol class="panel-gallery-list">
          {items.map((item, index) => {
            const media = library.get(item.media_id);
            const captionId = `caption-${item.id}`;
            return (
              <li key={item.id} class="panel-gallery-row">
                {media ? (
                  <MediaThumb item={media} />
                ) : (
                  <span class="panel-thumb panel-thumb-empty" />
                )}
                <div class="panel-gallery-body">
                  <span>{media ? mediaName(media) : item.media_id}</span>
                  <label for={captionId}>{texts.caption}</label>
                  <input
                    id={captionId}
                    type="text"
                    value={captions[item.id] ?? ''}
                    onInput={(e) => {
                      const value = e.currentTarget.value;
                      setCaptions((prev) => ({ ...prev, [item.id]: value }));
                    }}
                    onBlur={() => void saveCaption(item)}
                  />
                </div>
                <div class="panel-actions">
                  <button
                    type="button"
                    class="panel-btn panel-btn-ghost"
                    disabled={busy || index === 0}
                    onClick={() => void move(index, -1)}
                  >
                    {texts.moveUp}
                  </button>
                  <button
                    type="button"
                    class="panel-btn panel-btn-ghost"
                    disabled={busy || index === items.length - 1}
                    onClick={() => void move(index, 1)}
                  >
                    {texts.moveDown}
                  </button>
                  <button
                    type="button"
                    class="panel-btn panel-btn-ghost"
                    disabled={busy}
                    onClick={() => void remove(item)}
                  >
                    {texts.removePhoto}
                  </button>
                </div>
              </li>
            );
          })}
        </ol>
      )}
      <MediaChooser
        open={choosing}
        kind="image"
        csrfToken={csrfToken}
        common={common}
        texts={mediaTexts}
        exclude={inGallery}
        onSelect={(media) => void add(media)}
        onClose={() => setChoosing(false)}
      />
    </section>
  );
}
