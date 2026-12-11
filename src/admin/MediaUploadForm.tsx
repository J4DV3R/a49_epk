import { useState } from 'preact/hooks';
import { CONTENT_CHANGED_EVENT, errorTextFromCode, type PanelCommonTexts } from './clientText';
import {
  isPdfFile,
  MAX_DOCUMENT_BYTES,
  prepareFile,
  uploadMedia,
  type MediaItem,
  type MediaKind,
  type PreparedFile,
} from './mediaClient';
import { formatMb, type MediaTexts } from './mediaTexts';

interface Props {
  csrfToken: string;
  common: PanelCommonTexts;
  texts: MediaTexts;
  /** Tipo fijo (selector de un campo de foto o de documento); sin él, se elige. */
  kind?: MediaKind;
  /** Sustituir este archivo (mismo id) en vez de subir uno nuevo. */
  replace?: MediaItem;
  /** Prefijo de los `id` de los campos, para tener varios formularios en una página. */
  idPrefix?: string;
  onDone: (item: MediaItem) => void;
}

/**
 * Formulario para subir un archivo a la biblioteca o sustituir uno. Las imágenes para la web se
 * reducen en el navegador; los PDF y los archivos descargables (fotos o logos en alta para el kit)
 * se suben tal cual, por trozos si son grandes. Al sustituir se conservan el alt y el crédito si
 * no se escriben otros.
 */
export default function MediaUploadForm({
  csrfToken,
  common,
  texts,
  kind: fixedKind,
  replace,
  idPrefix = 'media',
  onDone,
}: Props) {
  const initialKind = replace?.kind ?? fixedKind ?? 'image';
  const [kind, setKind] = useState<MediaKind>(initialKind);
  const [file, setFile] = useState<File | null>(null);
  const [prepared, setPrepared] = useState<PreparedFile | null>(null);
  const [notice, setNotice] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [altEs, setAltEs] = useState(replace?.alt?.es ?? '');
  const [altEn, setAltEn] = useState(replace?.alt?.en ?? '');
  const [credit, setCredit] = useState(replace?.credit ?? '');
  const [bwFilter, setBwFilter] = useState(replace?.bw_filter ?? '');
  const [version, setVersion] = useState(replace ? '' : '1');
  const kindLocked = Boolean(replace || fixedKind);
  const id = (name: string) => `${idPrefix}-${name}`;

  const prepare = async (next: File | null, nextKind: MediaKind) => {
    setPrepared(null);
    setNotice(null);
    if (!next) return;
    if (nextKind === 'document' && next.size > MAX_DOCUMENT_BYTES) {
      setNotice({ kind: 'err', text: texts.fileTooLarge });
      return;
    }
    try {
      const ready = await prepareFile(next, nextKind);
      setPrepared(ready);
      if (ready.resized) {
        setNotice({
          kind: 'ok',
          text: `${texts.resizedNotice} (${formatMb(ready.resized.before)} MB → ${formatMb(ready.resized.after)} MB)`,
        });
      }
    } catch {
      setNotice({ kind: 'err', text: common.errorGeneric });
    }
  };

  const onFile = async (e: { currentTarget: HTMLInputElement }) => {
    const next = e.currentTarget.files?.[0] ?? null;
    setFile(next);
    // Un PDF solo puede ser un archivo descargable.
    const nextKind = next && isPdfFile(next) && !kindLocked ? 'document' : kind;
    if (nextKind !== kind) setKind(nextKind);
    await prepare(next, nextKind);
  };

  const onKind = async (next: MediaKind) => {
    setKind(next);
    await prepare(file, next);
  };

  const submit = async (e: SubmitEvent) => {
    e.preventDefault();
    if (!prepared) return;
    setBusy(true);
    setNotice(null);
    const res = await uploadMedia(
      prepared,
      { altEs, altEn, credit, bwFilter, version },
      csrfToken,
      {
        ...(replace ? { replaceId: replace.id } : {}),
        onProgress: (fraction) => setProgress(fraction),
      },
    );
    setBusy(false);
    setProgress(null);
    if (res.ok) {
      setFile(null);
      setPrepared(null);
      window.dispatchEvent(new CustomEvent(CONTENT_CHANGED_EVENT));
      onDone(res.data.item);
      return;
    }
    setNotice({
      kind: 'err',
      text:
        res.code === 'unavailable'
          ? texts.noStorage
          : res.code === 'payload_too_large'
            ? texts.fileTooLarge
            : errorTextFromCode(res.code, common),
    });
  };

  const accept =
    kind === 'image'
      ? 'image/jpeg,image/png,image/webp,image/avif'
      : 'application/pdf,image/jpeg,image/png';

  return (
    <form class="panel-form" onSubmit={submit}>
      {notice && (
        <p class={notice.kind === 'ok' ? 'panel-status-ok' : 'panel-alert'} role="status">
          {notice.text}
        </p>
      )}
      {replace && <p class="panel-muted">{texts.replaceHint}</p>}

      {!kindLocked && (
        <div class="panel-field">
          <label for={id('kind')}>{texts.kindLabel}</label>
          <select
            id={id('kind')}
            value={kind}
            onChange={(e) => void onKind(e.currentTarget.value as MediaKind)}
          >
            <option value="image">{texts.kindImage}</option>
            <option value="document">{texts.kindDocument}</option>
          </select>
        </div>
      )}

      <div class="panel-field">
        <label for={id('file')}>{texts.fileLabel}</label>
        <input id={id('file')} type="file" accept={accept} required onChange={onFile} />
      </div>

      {kind === 'image' ? (
        <>
          <div class="panel-field">
            <label for={id('alt-es')}>{texts.altEsLabel}</label>
            <input
              id={id('alt-es')}
              type="text"
              required
              value={altEs}
              onInput={(e) => setAltEs(e.currentTarget.value)}
            />
          </div>
          <div class="panel-field">
            <label for={id('alt-en')}>{texts.altEnLabel}</label>
            <input
              id={id('alt-en')}
              type="text"
              value={altEn}
              onInput={(e) => setAltEn(e.currentTarget.value)}
            />
          </div>
          <div class="panel-field">
            <label for={id('bw')}>{texts.bwFilterLabel}</label>
            <input
              id={id('bw')}
              type="text"
              value={bwFilter}
              placeholder="brightness(1) contrast(1)"
              onInput={(e) => setBwFilter(e.currentTarget.value)}
            />
          </div>
        </>
      ) : (
        <div class="panel-field">
          <label for={id('version')}>{texts.versionLabel}</label>
          <input
            id={id('version')}
            type="text"
            required
            value={version}
            onInput={(e) => setVersion(e.currentTarget.value)}
          />
        </div>
      )}

      <div class="panel-field">
        <label for={id('credit')}>{texts.creditLabel}</label>
        <input
          id={id('credit')}
          type="text"
          value={credit}
          onInput={(e) => setCredit(e.currentTarget.value)}
        />
      </div>

      <div class="panel-actions">
        <button type="submit" class="panel-btn" disabled={busy || !prepared}>
          {busy
            ? progress !== null && progress > 0 && progress < 1
              ? `${texts.uploading} ${Math.round(progress * 100)} %`
              : texts.uploading
            : replace
              ? texts.replace
              : texts.uploadBtn}
        </button>
      </div>
    </form>
  );
}
