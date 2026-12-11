import { useEffect, useState } from 'preact/hooks';
import { adminRequest } from './api';
import { CONTENT_CHANGED_EVENT, errorTextFromCode, type PanelCommonTexts } from './clientText';
import {
  listMediaItems,
  listMediaUsages,
  mediaFileUrl,
  mediaName,
  type MediaItem,
  type MediaKind,
  type MediaUsage,
} from './mediaClient';
import { MediaThumb } from './MediaChooser';
import MediaUploadForm from './MediaUploadForm';
import type { MediaTexts } from './mediaTexts';

interface Props {
  csrfToken: string;
  common: PanelCommonTexts;
  texts: MediaTexts;
  /** Etiquetas de los campos que usan archivos (`poster_id` → "Cartel"). */
  fieldLabels: Record<string, string>;
}

/**
 * Biblioteca de media (`/admin/media`): subir, ver dónde se usa cada archivo, sustituirlo (mismo
 * id: cambia en toda la web), editar su alt y crédito, y borrarlo si no se usa en ningún sitio.
 */
export default function MediaManager({ csrfToken, common, texts, fieldLabels }: Props) {
  const [items, setItems] = useState<MediaItem[] | null>(null);
  const [usages, setUsages] = useState<Record<string, MediaUsage[]>>({});
  const [filter, setFilter] = useState<MediaKind | 'all'>('all');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [uploadKey, setUploadKey] = useState(0);
  const [replacing, setReplacing] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editAltEs, setEditAltEs] = useState('');
  const [editAltEn, setEditAltEn] = useState('');
  const [editCredit, setEditCredit] = useState('');

  const load = async () => {
    const [all, used] = await Promise.all([listMediaItems(), listMediaUsages()]);
    setItems(all ?? []);
    setUsages(used);
  };

  useEffect(() => {
    void load();
  }, []);

  const changed = (text = common.saved) => {
    setMsg({ kind: 'ok', text });
    window.dispatchEvent(new CustomEvent(CONTENT_CHANGED_EVENT));
  };

  const onUploaded = (item: MediaItem) => {
    setItems((prev) => [...(prev ?? []), item]);
    setUploadKey((k) => k + 1);
    changed();
  };

  const onReplaced = (item: MediaItem) => {
    setItems((prev) => prev?.map((it) => (it.id === item.id ? item : it)) ?? []);
    setReplacing(null);
    changed();
  };

  const startEdit = (item: MediaItem) => {
    setEditingId(item.id);
    setReplacing(null);
    setEditAltEs(item.alt?.es ?? '');
    setEditAltEn(item.alt?.en ?? '');
    setEditCredit(item.credit ?? '');
  };

  const saveEdit = async (item: MediaItem) => {
    setBusy(true);
    setMsg(null);
    const alt =
      item.kind === 'image' && editAltEs.trim()
        ? { es: editAltEs.trim(), ...(editAltEn.trim() ? { en: editAltEn.trim() } : {}) }
        : undefined;
    const res = await adminRequest<{ item: MediaItem }>(
      `/api/admin/media/${encodeURIComponent(item.id)}`,
      {
        method: 'PATCH',
        body: { ...(alt ? { alt } : {}), credit: editCredit.trim() || null },
        csrfToken,
      },
    );
    setBusy(false);
    if (res.ok) {
      setItems((prev) => prev?.map((it) => (it.id === item.id ? res.data.item : it)) ?? []);
      setEditingId(null);
      changed();
      return;
    }
    setMsg({ kind: 'err', text: errorTextFromCode(res.code, common) });
  };

  const remove = async (item: MediaItem) => {
    if (!window.confirm(common.confirmDelete)) return;
    setBusy(true);
    setMsg(null);
    const res = await adminRequest(`/api/admin/media/${encodeURIComponent(item.id)}`, {
      method: 'DELETE',
      csrfToken,
    });
    setBusy(false);
    if (res.ok) {
      setItems((prev) => prev?.filter((it) => it.id !== item.id) ?? []);
      changed();
      return;
    }
    if (res.code === 'conflict') {
      setMsg({ kind: 'err', text: texts.inUse });
      void load();
      return;
    }
    setMsg({ kind: 'err', text: errorTextFromCode(res.code, common) });
  };

  const usageText = (use: MediaUsage) => {
    const field = use.field ? (fieldLabels[use.field] ?? use.field) : '';
    return [use.label, field].filter(Boolean).join(' · ');
  };

  const shown = (items ?? []).filter((item) => filter === 'all' || item.kind === filter);

  return (
    <div class="panel-wrap">
      <section class="panel-card" aria-labelledby="media-upload-title">
        <h2 id="media-upload-title">{texts.uploadTitle}</h2>
        <MediaUploadForm
          key={uploadKey}
          csrfToken={csrfToken}
          common={common}
          texts={texts}
          onDone={onUploaded}
        />
      </section>

      <section class="panel-wrap" aria-labelledby="media-existing-title">
        <div class="panel-toolbar">
          <h2 id="media-existing-title">{texts.existingTitle}</h2>
          <div class="panel-field">
            <label for="media-filter">{texts.kindLabel}</label>
            <select
              id="media-filter"
              value={filter}
              onChange={(e) => setFilter(e.currentTarget.value as MediaKind | 'all')}
            >
              <option value="all">{texts.all}</option>
              <option value="image">{texts.kindImage}</option>
              <option value="document">{texts.kindDocument}</option>
            </select>
          </div>
        </div>
        {msg && (
          <p class={msg.kind === 'ok' ? 'panel-status-ok' : 'panel-alert'} role="status">
            {msg.text}
          </p>
        )}
        {items === null ? (
          <p class="panel-muted">{common.loading}</p>
        ) : shown.length === 0 ? (
          <p class="panel-muted">{common.empty}</p>
        ) : (
          <ul class="panel-media-list">
            {shown.map((item) => {
              const used = usages[item.id] ?? [];
              const editing = editingId === item.id;
              return (
                <li key={item.id} class="panel-card panel-media-item">
                  <a href={mediaFileUrl(item)} target="_blank" rel="noopener" title={texts.open}>
                    <MediaThumb item={item} />
                  </a>
                  <div class="panel-media-body">
                    <h3>{mediaName(item)}</h3>
                    <p class="panel-mono panel-muted">{item.path}</p>
                    {item.credit && !editing && <p class="panel-muted">© {item.credit}</p>}
                    <div>
                      <span class="panel-muted">{texts.usedIn}: </span>
                      {used.length === 0 ? (
                        <span class="panel-muted">{texts.unused}</span>
                      ) : (
                        <ul class="panel-usages">
                          {used.map((use) => (
                            <li key={`${use.entity}-${use.id}-${use.field ?? ''}`}>
                              {use.href ? <a href={use.href}>{usageText(use)}</a> : usageText(use)}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>

                    {editing && (
                      <div class="panel-form">
                        {item.kind === 'image' && (
                          <>
                            <div class="panel-field">
                              <label for={`edit-alt-es-${item.id}`}>{texts.altEsLabel}</label>
                              <input
                                id={`edit-alt-es-${item.id}`}
                                type="text"
                                value={editAltEs}
                                onInput={(e) => setEditAltEs(e.currentTarget.value)}
                              />
                            </div>
                            <div class="panel-field">
                              <label for={`edit-alt-en-${item.id}`}>{texts.altEnLabel}</label>
                              <input
                                id={`edit-alt-en-${item.id}`}
                                type="text"
                                value={editAltEn}
                                onInput={(e) => setEditAltEn(e.currentTarget.value)}
                              />
                            </div>
                          </>
                        )}
                        <div class="panel-field">
                          <label for={`edit-credit-${item.id}`}>{texts.creditLabel}</label>
                          <input
                            id={`edit-credit-${item.id}`}
                            type="text"
                            value={editCredit}
                            onInput={(e) => setEditCredit(e.currentTarget.value)}
                          />
                        </div>
                      </div>
                    )}

                    {replacing === item.id && (
                      <MediaUploadForm
                        csrfToken={csrfToken}
                        common={common}
                        texts={texts}
                        replace={item}
                        idPrefix={`replace-${item.id}`}
                        onDone={onReplaced}
                      />
                    )}

                    <div class="panel-actions">
                      {editing ? (
                        <>
                          <button
                            type="button"
                            class="panel-btn"
                            disabled={busy}
                            onClick={() => void saveEdit(item)}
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
                            aria-expanded={replacing === item.id}
                            onClick={() => {
                              setEditingId(null);
                              setReplacing(replacing === item.id ? null : item.id);
                            }}
                          >
                            {replacing === item.id ? common.cancel : texts.replace}
                          </button>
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
                            disabled={busy || used.length > 0}
                            title={used.length > 0 ? texts.inUse : undefined}
                            onClick={() => void remove(item)}
                          >
                            {common.del}
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
