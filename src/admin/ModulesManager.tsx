import { useEffect, useState } from 'preact/hooks';
import { adminRequest } from './api';
import { CONTENT_CHANGED_EVENT, errorTextFromCode, type PanelCommonTexts } from './clientText';

interface ModuleRow {
  key: string;
  audience: string;
  enabled: boolean;
  order: number;
  admin: { label: { es?: string } } | null;
}

interface Props {
  csrfToken: string;
  common: PanelCommonTexts;
  texts: {
    moduleLabel: string;
    enabledLabel: string;
    orderLabel: string;
  };
}

export default function ModulesManager({ csrfToken, common, texts }: Props) {
  const [modules, setModules] = useState<ModuleRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    void (async () => {
      const res = await adminRequest<{ modules: ModuleRow[] }>('/api/admin/modules');
      setLoading(false);
      if (res.ok) setModules(res.data.modules);
    })();
  }, []);

  const updateRow = (key: string, patch: Partial<Pick<ModuleRow, 'enabled' | 'order'>>) => {
    setModules((prev) => prev.map((m) => (m.key === key ? { ...m, ...patch } : m)));
  };

  const saveAll = async (e: SubmitEvent) => {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    const body = Object.fromEntries(
      modules.map((m) => [m.key, { enabled: m.enabled, order: m.order }]),
    );
    const res = await adminRequest('/api/admin/modules', {
      method: 'PATCH',
      body,
      csrfToken,
    });
    setBusy(false);
    if (res.ok) {
      setMsg({ kind: 'ok', text: common.saved });
      window.dispatchEvent(new CustomEvent(CONTENT_CHANGED_EVENT));
      return;
    }
    setMsg({ kind: 'err', text: errorTextFromCode(res.code, common) });
  };

  if (loading) return <p class="panel-muted">{common.loading}</p>;

  return (
    <form class="panel-form" onSubmit={saveAll}>
      {msg && (
        <p class={msg.kind === 'ok' ? 'panel-status-ok' : 'panel-alert'} role="alert">
          {msg.text}
        </p>
      )}
      <div class="panel-table-wrap">
        <table class="panel-table">
          <thead>
            <tr>
              <th>{texts.moduleLabel}</th>
              <th>{texts.enabledLabel}</th>
              <th>{texts.orderLabel}</th>
            </tr>
          </thead>
          <tbody>
            {modules.map((mod) => (
              <tr key={mod.key}>
                <td>
                  <strong>{mod.admin?.label.es ?? mod.key}</strong>
                  <div class="panel-muted panel-mono">{mod.key}</div>
                </td>
                <td>
                  <input
                    type="checkbox"
                    aria-label={`${texts.enabledLabel} ${mod.key}`}
                    checked={mod.enabled}
                    onChange={(e) => updateRow(mod.key, { enabled: e.currentTarget.checked })}
                  />
                </td>
                <td>
                  <input
                    type="number"
                    aria-label={`${texts.orderLabel} ${mod.key}`}
                    value={mod.order}
                    step={1}
                    onInput={(e) =>
                      updateRow(mod.key, { order: Number(e.currentTarget.value) || 0 })
                    }
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div class="panel-actions">
        <button type="submit" class="panel-btn" disabled={busy}>
          {busy ? common.saving : common.save}
        </button>
      </div>
    </form>
  );
}
