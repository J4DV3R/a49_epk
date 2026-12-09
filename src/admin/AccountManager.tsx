import { useEffect, useState } from 'preact/hooks';
import { adminRequest } from './api';
import { errorTextFromCode, formatDateTimeEs, type PanelCommonTexts } from './clientText';

interface SessionRow {
  id: string;
  uaSummary: string;
  lastSeenAt: string;
  expiresAt: string;
  current: boolean;
}

interface Props {
  csrfToken: string;
  common: PanelCommonTexts;
  texts: {
    sessionsTitle: string;
    deviceCol: string;
    lastSeenCol: string;
    currentLabel: string;
    revokeBtn: string;
    deleteTitle: string;
    deleteWarning: string;
    passwordLabel: string;
    deleteBtn: string;
  };
}

export default function AccountManager({ csrfToken, common, texts }: Props) {
  const [sessions, setSessions] = useState<SessionRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    void (async () => {
      const res = await adminRequest<{ sessions: SessionRow[] }>('/api/account/sessions');
      setLoading(false);
      if (res.ok) setSessions(res.data.sessions);
    })();
  }, []);

  const revoke = async (id: string, isCurrent: boolean) => {
    setBusy(true);
    setMsg(null);
    const res = await adminRequest(`/api/account/sessions/${id}`, {
      method: 'DELETE',
      csrfToken,
    });
    setBusy(false);
    if (res.ok) {
      if (isCurrent) {
        window.location.href = '/admin/login';
        return;
      }
      setSessions((prev) => prev.filter((s) => s.id !== id));
      return;
    }
    setMsg({ kind: 'err', text: errorTextFromCode(res.code, common) });
  };

  const deleteAccount = async (e: SubmitEvent) => {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    const res = await adminRequest('/api/account', {
      method: 'DELETE',
      body: { password },
      csrfToken,
    });
    setBusy(false);
    if (res.ok) {
      window.location.href = '/admin/login';
      return;
    }
    setMsg({ kind: 'err', text: errorTextFromCode(res.code, common) });
  };

  return (
    <div style={{ display: 'grid', gap: '32px' }}>
      {msg && (
        <p class={msg.kind === 'ok' ? 'panel-status-ok' : 'panel-alert'} role="alert">
          {msg.text}
        </p>
      )}

      <div style={{ display: 'grid', gap: '14px' }}>
        <h2>{texts.sessionsTitle}</h2>
        {loading ? (
          <p class="panel-muted">{common.loading}</p>
        ) : sessions.length === 0 ? (
          <p class="panel-muted">{common.empty}</p>
        ) : (
          <div class="panel-table-wrap">
            <table class="panel-table">
              <thead>
                <tr>
                  <th>{texts.deviceCol}</th>
                  <th>{texts.lastSeenCol}</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {sessions.map((s) => (
                  <tr key={s.id}>
                    <td>
                      {s.uaSummary}{' '}
                      {s.current && <span class="panel-muted">({texts.currentLabel})</span>}
                    </td>
                    <td>{formatDateTimeEs(s.lastSeenAt)}</td>
                    <td>
                      <button
                        type="button"
                        class="panel-btn panel-btn-ghost"
                        disabled={busy}
                        onClick={() => revoke(s.id, s.current)}
                      >
                        {texts.revokeBtn}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <form class="panel-form" onSubmit={deleteAccount}>
        <h2>{texts.deleteTitle}</h2>
        <p class="panel-muted">{texts.deleteWarning}</p>
        <div class="panel-field">
          <label for="acc-del-pwd">{texts.passwordLabel}</label>
          <input
            id="acc-del-pwd"
            type="password"
            required
            autocomplete="current-password"
            value={password}
            onInput={(e) => setPassword(e.currentTarget.value)}
          />
        </div>
        <div class="panel-actions">
          <button type="submit" class="panel-btn" disabled={busy}>
            {texts.deleteBtn}
          </button>
        </div>
      </form>
    </div>
  );
}
