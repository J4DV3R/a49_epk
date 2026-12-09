import { useEffect, useState } from 'preact/hooks';
import { adminRequest } from './api';
import { checkPdfUpload, prepareImageForUpload } from './imageResize';
import { CONTENT_CHANGED_EVENT, errorTextFromCode, type PanelCommonTexts } from './clientText';

export interface MediaTexts {
  uploadTitle: string;
  fileLabel: string;
  kindLabel: string;
  kindImage: string;
  kindDocument: string;
  altEsLabel: string;
  altEnLabel: string;
  creditLabel: string;
  bwFilterLabel: string;
  versionLabel: string;
  uploadBtn: string;
  uploading: string;
  resizedNotice: string;
  pdfTooLarge: string;
  existingTitle: string;
  pathLabel: string;
  noStorage: string;
}

interface MediaItem {
  id: string;
  kind: 'image' | 'document';
  path: string;
  content_type: string;
  width: number | null;
  height: number | null;
  alt: { es?: string; en?: string } | null;
  credit: string | null;
  bw_filter: string | null;
}

interface Props {
  csrfToken: string;
  common: PanelCommonTexts;
  texts: MediaTexts;
}

export default function MediaManager({ csrfToken, common, texts }: Props) {
  const [items, setItems] = useState<MediaItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const [kind, setKind] = useState<'image' | 'document'>('image');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [dims, setDims] = useState<{ width: number; height: number } | null>(null);
  const [fileNotice, setFileNotice] = useState<string | null>(null);
  const [blockedPdf, setBlockedPdf] = useState(false);

  const [altEs, setAltEs] = useState('');
  const [altEn, setAltEn] = useState('');
  const [credit, setCredit] = useState('');
  const [bwFilter, setBwFilter] = useState('');
  const [version, setVersion] = useState('1');

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editAltEs, setEditAltEs] = useState('');
  const [editCredit, setEditCredit] = useState('');

  const load = async () => {
    setLoading(true);
    const res = await adminRequest<{ items: MediaItem[] }>('/api/admin/media');
    setLoading(false);
    if (res.ok) setItems(res.data.items);
  };

  useEffect(() => {
    void load();
  }, []);

  const handleFileChange = async (e: { currentTarget: HTMLInputElement }) => {
    const file = e.currentTarget.files?.[0] ?? null;
    setSelectedFile(null);
    setDims(null);
    setFileNotice(null);
    setBlockedPdf(false);
    setMsg(null);
    if (!file) return;

    const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
    if (isPdf) {
      setKind('document');
      const check = checkPdfUpload(file);
      if (check.overLimit) {
        setBlockedPdf(true);
        setFileNotice(texts.pdfTooLarge);
        return;
      }
      setSelectedFile(file);
      return;
    }

    setKind('image');
    try {
      const prepared = await prepareImageForUpload(file);
      setSelectedFile(prepared.file);
      setDims({ width: prepared.width, height: prepared.height });
      if (prepared.resized) {
        const beforeMb = (prepared.originalSize / 1_000_000).toFixed(1);
        const afterMb = (prepared.finalSize / 1_000_000).toFixed(1);
        setFileNotice(`${texts.resizedNotice} (${beforeMb} MB → ${afterMb} MB)`);
      }
    } catch {
      setMsg({ kind: 'err', text: common.errorGeneric });
    }
  };

  const handleUpload = async (e: SubmitEvent) => {
    e.preventDefault();
    if (!selectedFile || blockedPdf) return;
    setBusy(true);
    setMsg(null);

    const fd = new FormData();
    fd.set('kind', kind);
    fd.set('file', selectedFile);
    if (kind === 'image') {
      if (dims) {
        fd.set('width', String(dims.width));
        fd.set('height', String(dims.height));
      }
      if (altEs.trim()) fd.set('alt_es', altEs.trim());
      if (altEn.trim()) fd.set('alt_en', altEn.trim());
      if (bwFilter.trim()) fd.set('bw_filter', bwFilter.trim());
    } else {
      fd.set('version', version.trim() || '1');
    }
    if (credit.trim()) fd.set('credit', credit.trim());

    const res = await adminRequest<{ item: MediaItem }>('/api/admin/media', {
      method: 'POST',
      formData: fd,
      csrfToken,
    });
    setBusy(false);

    if (res.ok) {
      setItems((prev) => [...prev, res.data.item]);
      setSelectedFile(null);
      setAltEs('');
      setAltEn('');
      setCredit('');
      setBwFilter('');
      setFileNotice(null);
      setMsg({ kind: 'ok', text: common.saved });
      window.dispatchEvent(new CustomEvent(CONTENT_CHANGED_EVENT));
      return;
    }

    setMsg({
      kind: 'err',
      text: res.code === 'unavailable' ? texts.noStorage : errorTextFromCode(res.code, common),
    });
  };

  const startEdit = (item: MediaItem) => {
    setEditingId(item.id);
    setEditAltEs(item.alt?.es ?? '');
    setEditCredit(item.credit ?? '');
  };

  const saveEdit = async (item: MediaItem) => {
    setBusy(true);
    setMsg(null);
    const res = await adminRequest<{ item: MediaItem }>(`/api/admin/media/${item.id}`, {
      method: 'PATCH',
      body: {
        ...(item.kind === 'image' && editAltEs.trim()
          ? { alt: { es: editAltEs.trim(), ...(item.alt?.en ? { en: item.alt.en } : {}) } }
          : {}),
        credit: editCredit.trim() || null,
      },
      csrfToken,
    });
    setBusy(false);
    if (res.ok) {
      setItems((prev) => prev.map((it) => (it.id === item.id ? res.data.item : it)));
      setEditingId(null);
      setMsg({ kind: 'ok', text: common.saved });
      window.dispatchEvent(new CustomEvent(CONTENT_CHANGED_EVENT));
      return;
    }
    setMsg({ kind: 'err', text: errorTextFromCode(res.code, common) });
  };

  const remove = async (id: string) => {
    setBusy(true);
    const res = await adminRequest(`/api/admin/media/${id}`, {
      method: 'DELETE',
      csrfToken,
    });
    setBusy(false);
    if (res.ok) {
      setItems((prev) => prev.filter((it) => it.id !== id));
      window.dispatchEvent(new CustomEvent(CONTENT_CHANGED_EVENT));
      return;
    }
    setMsg({ kind: 'err', text: errorTextFromCode(res.code, common) });
  };

  return (
    <div style={{ display: 'grid', gap: '28px' }}>
      <form class="panel-form" onSubmit={handleUpload}>
        <h2>{texts.uploadTitle}</h2>
        {msg && (
          <p class={msg.kind === 'ok' ? 'panel-status-ok' : 'panel-alert'} role="alert">
            {msg.text}
          </p>
        )}
        {fileNotice && (
          <p class={blockedPdf ? 'panel-alert' : 'panel-status-ok'} role="status">
            {fileNotice}
          </p>
        )}

        <div class="panel-field">
          <label for="media-file">{texts.fileLabel}</label>
          <input
            id="media-file"
            type="file"
            accept="image/jpeg,image/png,image/webp,image/avif,application/pdf"
            required
            onChange={handleFileChange}
          />
        </div>

        <div class="panel-field">
          <label for="media-kind">{texts.kindLabel}</label>
          <select
            id="media-kind"
            value={kind}
            onChange={(e) => setKind(e.currentTarget.value as 'image' | 'document')}
          >
            <option value="image">{texts.kindImage}</option>
            <option value="document">{texts.kindDocument}</option>
          </select>
        </div>

        {kind === 'image' ? (
          <>
            <div class="panel-field">
              <label for="media-alt-es">{texts.altEsLabel}</label>
              <input
                id="media-alt-es"
                type="text"
                required
                value={altEs}
                onInput={(e) => setAltEs(e.currentTarget.value)}
              />
            </div>
            <div class="panel-field">
              <label for="media-alt-en">{texts.altEnLabel}</label>
              <input
                id="media-alt-en"
                type="text"
                value={altEn}
                onInput={(e) => setAltEn(e.currentTarget.value)}
              />
            </div>
            <div class="panel-field">
              <label for="media-bw">{texts.bwFilterLabel}</label>
              <input
                id="media-bw"
                type="text"
                value={bwFilter}
                placeholder="brightness(1) contrast(1)"
                onInput={(e) => setBwFilter(e.currentTarget.value)}
              />
            </div>
          </>
        ) : (
          <div class="panel-field">
            <label for="media-version">{texts.versionLabel}</label>
            <input
              id="media-version"
              type="text"
              required
              value={version}
              onInput={(e) => setVersion(e.currentTarget.value)}
            />
          </div>
        )}

        <div class="panel-field">
          <label for="media-credit">{texts.creditLabel}</label>
          <input
            id="media-credit"
            type="text"
            value={credit}
            onInput={(e) => setCredit(e.currentTarget.value)}
          />
        </div>

        <div class="panel-actions">
          <button type="submit" class="panel-btn" disabled={busy || blockedPdf || !selectedFile}>
            {busy ? texts.uploading : texts.uploadBtn}
          </button>
        </div>
      </form>

      <div style={{ display: 'grid', gap: '14px' }}>
        <h2>{texts.existingTitle}</h2>
        {loading ? (
          <p class="panel-muted">{common.loading}</p>
        ) : items.length === 0 ? (
          <p class="panel-muted">{common.empty}</p>
        ) : (
          <div class="panel-table-wrap">
            <table class="panel-table">
              <thead>
                <tr>
                  <th>{texts.pathLabel}</th>
                  <th>{texts.kindLabel}</th>
                  <th>{texts.altEsLabel}</th>
                  <th>{texts.creditLabel}</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr key={item.id}>
                    <td class="panel-mono">{item.path}</td>
                    <td>{item.kind === 'image' ? texts.kindImage : texts.kindDocument}</td>
                    <td>
                      {editingId === item.id && item.kind === 'image' ? (
                        <input
                          type="text"
                          value={editAltEs}
                          onInput={(e) => setEditAltEs(e.currentTarget.value)}
                        />
                      ) : (
                        (item.alt?.es ?? '—')
                      )}
                    </td>
                    <td>
                      {editingId === item.id ? (
                        <input
                          type="text"
                          value={editCredit}
                          onInput={(e) => setEditCredit(e.currentTarget.value)}
                        />
                      ) : (
                        (item.credit ?? '—')
                      )}
                    </td>
                    <td>
                      <div class="panel-actions">
                        {editingId === item.id ? (
                          <>
                            <button
                              type="button"
                              class="panel-btn"
                              disabled={busy}
                              onClick={() => saveEdit(item)}
                            >
                              {common.save}
                            </button>
                            <button
                              type="button"
                              class="panel-btn panel-btn-ghost"
                              onClick={() => setEditingId(null)}
                            >
                              {common.cancel}
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              type="button"
                              class="panel-btn panel-btn-ghost"
                              onClick={() => startEdit(item)}
                            >
                              {common.edit}
                            </button>
                            <button
                              type="button"
                              class="panel-btn panel-btn-ghost"
                              disabled={busy}
                              onClick={() => remove(item.id)}
                            >
                              {common.del}
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
