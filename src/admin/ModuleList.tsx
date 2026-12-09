import { useState } from 'preact/hooks';
import { adminRequest } from './api';
import { CONTENT_CHANGED_EVENT, errorTextFromCode, type PanelCommonTexts } from './clientText';

export interface ModuleActionButton {
  key: string;
  label: string;
  endpoint: string;
  method: 'GET' | 'POST';
  download?: boolean;
}

interface Props {
  moduleKey: string;
  initialItems: readonly Record<string, unknown>[];
  actions?: readonly ModuleActionButton[];
  csrfToken: string;
  common: PanelCommonTexts;
  texts: {
    itemLabel: string;
    actionsHeading: string;
    actionDone: string;
  };
}

function summarizeRecord(item: Record<string, unknown>): string {
  for (const field of ['name', 'title', 'outlet', 'slug', 'email']) {
    const val = item[field];
    if (typeof val === 'string' && val.trim()) return val;
    if (val && typeof val === 'object' && typeof (val as { es?: unknown }).es === 'string') {
      return (val as { es: string }).es;
    }
  }
  return String(item.id ?? '');
}

export default function ModuleList({
  moduleKey,
  initialItems,
  actions = [],
  csrfToken,
  common,
  texts,
}: Props) {
  const [items, setItems] = useState<readonly Record<string, unknown>[]>(initialItems);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [message, setMessage] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const remove = async (id: string) => {
    setBusy(true);
    setMessage(null);
    const res = await adminRequest(`/api/admin/${moduleKey}/${id}`, {
      method: 'DELETE',
      csrfToken,
    });
    setBusy(false);
    setConfirmId(null);
    if (res.ok) {
      setItems((prev) => prev.filter((row) => row.id !== id));
      window.dispatchEvent(new CustomEvent(CONTENT_CHANGED_EVENT));
      return;
    }
    setMessage({ kind: 'err', text: errorTextFromCode(res.code, common) });
  };

  const runAction = async (action: ModuleActionButton) => {
    if (action.method === 'GET' && action.download) {
      window.location.href = action.endpoint;
      return;
    }
    setBusy(true);
    setMessage(null);
    const res = await adminRequest(action.endpoint, {
      method: action.method,
      csrfToken,
    });
    setBusy(false);
    if (res.ok) {
      setMessage({ kind: 'ok', text: texts.actionDone });
      return;
    }
    setMessage({ kind: 'err', text: errorTextFromCode(res.code, common) });
  };

  return (
    <div style={{ display: 'grid', gap: '18px' }}>
      <div class="panel-toolbar">
        <a href={`/admin/${moduleKey}/nuevo`} class="panel-btn">
          {common.create}
        </a>
        {actions.length > 0 && (
          <div class="panel-actions" aria-label={texts.actionsHeading}>
            {actions.map((action) => (
              <button
                key={action.key}
                type="button"
                class="panel-btn panel-btn-ghost"
                disabled={busy}
                onClick={() => runAction(action)}
              >
                {action.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {message && (
        <p class={message.kind === 'ok' ? 'panel-status-ok' : 'panel-alert'} role="alert">
          {message.text}
        </p>
      )}

      {items.length === 0 ? (
        <p class="panel-muted">{common.empty}</p>
      ) : (
        <div class="panel-table-wrap">
          <table class="panel-table">
            <thead>
              <tr>
                <th>{texts.itemLabel}</th>
                <th>{common.status}</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {items.map((item) => {
                const id = String(item.id ?? '');
                const status = typeof item.status === 'string' ? item.status : null;
                return (
                  <tr key={id}>
                    <td>
                      <a href={`/admin/${moduleKey}/${id}`}>{summarizeRecord(item)}</a>
                      {typeof item.slug === 'string' && (
                        <div class="panel-muted panel-mono">{item.slug}</div>
                      )}
                    </td>
                    <td>
                      {status === 'published'
                        ? common.published
                        : status === 'draft'
                          ? common.draft
                          : '—'}
                    </td>
                    <td>
                      <div class="panel-actions">
                        <a href={`/admin/${moduleKey}/${id}`} class="panel-btn panel-btn-ghost">
                          {common.edit}
                        </a>
                        {confirmId === id ? (
                          <>
                            <button
                              type="button"
                              class="panel-btn"
                              disabled={busy}
                              onClick={() => remove(id)}
                            >
                              {common.confirmDelete}
                            </button>
                            <button
                              type="button"
                              class="panel-btn panel-btn-ghost"
                              onClick={() => setConfirmId(null)}
                            >
                              {common.cancel}
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            class="panel-btn panel-btn-ghost"
                            onClick={() => setConfirmId(id)}
                          >
                            {common.del}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
