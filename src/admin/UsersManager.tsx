import { useEffect, useState } from 'preact/hooks';
import { adminRequest } from './api';
import { errorTextFromCode, type PanelCommonTexts } from './clientText';

export interface UsersTexts {
  inviteTitle: string;
  emailLabel: string;
  nameLabel: string;
  roleLabel: string;
  inviteBtn: string;
  inviteLinkTitle: string;
  resetBtn: string;
  resetLinkTitle: string;
  listTitle: string;
  verificationLabel: string;
}

interface UserItem {
  id: string;
  email: string;
  name: string;
  role: 'admin' | 'editor';
  emailVerification: 'provisional' | 'verified';
}

interface Props {
  currentUserId: string;
  csrfToken: string;
  common: PanelCommonTexts;
  roles: Readonly<Record<'admin' | 'editor', string>>;
  texts: UsersTexts;
}

export default function UsersManager({ currentUserId, csrfToken, common, roles, texts }: Props) {
  const [users, setUsers] = useState<UserItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [generatedLink, setGeneratedLink] = useState<{ label: string; url: string } | null>(null);
  const [copied, setCopied] = useState(false);

  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [role, setRole] = useState<'admin' | 'editor'>('editor');

  useEffect(() => {
    void (async () => {
      const res = await adminRequest<{ users: UserItem[] }>('/api/admin/users');
      setLoading(false);
      if (res.ok) setUsers(res.data.users);
    })();
  }, []);

  const invite = async (e: SubmitEvent) => {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    setCopied(false);
    const res = await adminRequest<{ invitation: { invite_url: string } }>('/api/admin/users', {
      method: 'POST',
      body: { email, name, role },
      csrfToken,
    });
    setBusy(false);
    if (res.ok) {
      setEmail('');
      setName('');
      setGeneratedLink({ label: texts.inviteLinkTitle, url: res.data.invitation.invite_url });
      return;
    }
    setMsg({ kind: 'err', text: errorTextFromCode(res.code, common) });
  };

  const changeRole = async (id: string, nextRole: 'admin' | 'editor') => {
    setBusy(true);
    setMsg(null);
    const res = await adminRequest<{ user: UserItem }>(`/api/admin/users/${id}`, {
      method: 'PATCH',
      body: { role: nextRole },
      csrfToken,
    });
    setBusy(false);
    if (res.ok) {
      setUsers((prev) => prev.map((u) => (u.id === id ? res.data.user : u)));
      setMsg({ kind: 'ok', text: common.saved });
      return;
    }
    setMsg({ kind: 'err', text: errorTextFromCode(res.code, common) });
  };

  const createReset = async (id: string) => {
    setBusy(true);
    setMsg(null);
    setCopied(false);
    const res = await adminRequest<{ reset: { reset_url: string } }>(
      `/api/admin/users/${id}/reset`,
      { method: 'POST', csrfToken },
    );
    setBusy(false);
    if (res.ok) {
      setGeneratedLink({ label: texts.resetLinkTitle, url: res.data.reset.reset_url });
      return;
    }
    setMsg({ kind: 'err', text: errorTextFromCode(res.code, common) });
  };

  const remove = async (id: string) => {
    setBusy(true);
    setMsg(null);
    const res = await adminRequest(`/api/admin/users/${id}`, {
      method: 'DELETE',
      csrfToken,
    });
    setBusy(false);
    if (res.ok) {
      setUsers((prev) => prev.filter((u) => u.id !== id));
      return;
    }
    setMsg({ kind: 'err', text: errorTextFromCode(res.code, common) });
  };

  const copyLink = async () => {
    if (!generatedLink) return;
    await navigator.clipboard?.writeText(generatedLink.url);
    setCopied(true);
  };

  return (
    <div style={{ display: 'grid', gap: '28px' }}>
      <form class="panel-form" onSubmit={invite}>
        <h2>{texts.inviteTitle}</h2>
        {msg && (
          <p class={msg.kind === 'ok' ? 'panel-status-ok' : 'panel-alert'} role="alert">
            {msg.text}
          </p>
        )}

        <div class="panel-field">
          <label for="inv-email">{texts.emailLabel}</label>
          <input
            id="inv-email"
            type="email"
            required
            value={email}
            onInput={(e) => setEmail(e.currentTarget.value)}
          />
        </div>

        <div class="panel-field">
          <label for="inv-name">{texts.nameLabel}</label>
          <input
            id="inv-name"
            type="text"
            required
            value={name}
            onInput={(e) => setName(e.currentTarget.value)}
          />
        </div>

        <div class="panel-field">
          <label for="inv-role">{texts.roleLabel}</label>
          <select
            id="inv-role"
            value={role}
            onChange={(e) => setRole(e.currentTarget.value as 'admin' | 'editor')}
          >
            <option value="editor">{roles.editor}</option>
            <option value="admin">{roles.admin}</option>
          </select>
        </div>

        <div class="panel-actions">
          <button type="submit" class="panel-btn" disabled={busy}>
            {texts.inviteBtn}
          </button>
        </div>
      </form>

      {generatedLink && (
        <div class="panel-card" role="status">
          <strong>{generatedLink.label}</strong>
          <code class="panel-mono">{generatedLink.url}</code>
          <div class="panel-actions">
            <button type="button" class="panel-btn panel-btn-ghost" onClick={copyLink}>
              {copied ? common.copied : common.copy}
            </button>
          </div>
        </div>
      )}

      <div style={{ display: 'grid', gap: '14px' }}>
        <h2>{texts.listTitle}</h2>
        {loading ? (
          <p class="panel-muted">{common.loading}</p>
        ) : (
          <div class="panel-table-wrap">
            <table class="panel-table">
              <thead>
                <tr>
                  <th>{texts.nameLabel}</th>
                  <th>{texts.emailLabel}</th>
                  <th>{texts.roleLabel}</th>
                  <th>{texts.verificationLabel}</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.id}>
                    <td>{u.name}</td>
                    <td class="panel-mono">{u.email}</td>
                    <td>
                      <select
                        aria-label={`${texts.roleLabel} ${u.name}`}
                        value={u.role}
                        disabled={busy}
                        onChange={(e) =>
                          changeRole(u.id, e.currentTarget.value as 'admin' | 'editor')
                        }
                      >
                        <option value="editor">{roles.editor}</option>
                        <option value="admin">{roles.admin}</option>
                      </select>
                    </td>
                    <td>{u.emailVerification}</td>
                    <td>
                      <div class="panel-actions">
                        <button
                          type="button"
                          class="panel-btn panel-btn-ghost"
                          disabled={busy}
                          onClick={() => createReset(u.id)}
                        >
                          {texts.resetBtn}
                        </button>
                        {u.id !== currentUserId && (
                          <button
                            type="button"
                            class="panel-btn panel-btn-ghost"
                            disabled={busy}
                            onClick={() => remove(u.id)}
                          >
                            {common.del}
                          </button>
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
