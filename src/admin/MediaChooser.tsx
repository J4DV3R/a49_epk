import { useEffect, useRef, useState } from 'preact/hooks';
import type { PanelCommonTexts } from './clientText';
import {
  isPdf,
  listMediaItems,
  mediaFileUrl,
  mediaName,
  type MediaItem,
  type MediaKind,
} from './mediaClient';
import MediaUploadForm from './MediaUploadForm';
import type { MediaTexts } from './mediaTexts';

interface Props {
  open: boolean;
  kind: MediaKind;
  csrfToken: string;
  common: PanelCommonTexts;
  texts: MediaTexts;
  /** Ids que no se ofrecen (p. ej., las fotos que ya están en la galería). */
  exclude?: ReadonlySet<string>;
  onSelect: (item: MediaItem) => void;
  onClose: () => void;
}

/** Miniatura de un archivo de la biblioteca: la imagen, o el tipo si es un PDF. */
export function MediaThumb({ item }: { item: MediaItem }) {
  if (isPdf(item)) {
    return (
      <span class="panel-thumb panel-thumb-doc" aria-hidden="true">
        PDF
      </span>
    );
  }
  return (
    <img
      class="panel-thumb"
      src={mediaFileUrl(item)}
      alt=""
      loading="lazy"
      decoding="async"
      width={item.width ?? undefined}
      height={item.height ?? undefined}
    />
  );
}

/**
 * Ventana para elegir un archivo de la biblioteca (solo los del tipo del campo) o subir uno
 * nuevo, que queda elegido al terminar. Es un `<dialog>` modal: Esc lo cierra.
 */
export default function MediaChooser({
  open,
  kind,
  csrfToken,
  common,
  texts,
  exclude,
  onSelect,
  onClose,
}: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [tab, setTab] = useState<'library' | 'upload'>('library');
  const [items, setItems] = useState<MediaItem[] | null>(null);

  useEffect(() => {
    const el = dialog.current;
    if (!el) return;
    if (open && !el.open) {
      el.showModal();
      setTab('library');
      void listMediaItems().then((all) => setItems(all ?? []));
    } else if (!open && el.open) {
      el.close();
    }
  }, [open]);

  const candidates = (items ?? []).filter((item) => item.kind === kind && !exclude?.has(item.id));

  return (
    <dialog ref={dialog} class="panel-dialog" onClose={onClose} aria-labelledby="chooser-title">
      <div class="panel-dialog-head">
        <h2 id="chooser-title">{tab === 'library' ? texts.libraryTab : texts.uploadTab}</h2>
        <button type="button" class="panel-btn panel-btn-ghost" onClick={onClose}>
          {texts.close}
        </button>
      </div>
      <div class="panel-tabs" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'library'}
          class="panel-tab"
          onClick={() => setTab('library')}
        >
          {texts.libraryTab}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'upload'}
          class="panel-tab"
          onClick={() => setTab('upload')}
        >
          {texts.uploadTab}
        </button>
      </div>

      {tab === 'library' ? (
        items === null ? (
          <p class="panel-muted">{common.loading}</p>
        ) : candidates.length === 0 ? (
          <p class="panel-muted">{common.empty}</p>
        ) : (
          <ul class="panel-media-grid">
            {candidates.map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  class="panel-media-pick"
                  onClick={() => onSelect(item)}
                  aria-label={`${texts.select}: ${mediaName(item)}`}
                >
                  <MediaThumb item={item} />
                  <span class="panel-media-name">{mediaName(item)}</span>
                </button>
              </li>
            ))}
          </ul>
        )
      ) : (
        open && (
          <MediaUploadForm
            csrfToken={csrfToken}
            common={common}
            texts={texts}
            kind={kind}
            idPrefix="chooser"
            onDone={onSelect}
          />
        )
      )}
    </dialog>
  );
}
