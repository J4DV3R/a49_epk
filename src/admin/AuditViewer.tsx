import { useEffect, useState } from 'preact/hooks';
import { adminRequest } from './api';
import { formatDateTimeEs, type PanelCommonTexts } from './clientText';

interface AuditRow {
  id: string;
  user_id: string | null;
  action: string;
  entity: string;
  entity_id: string | null;
  created_at: string;
}

interface Props {
  common: PanelCommonTexts;
  texts: {
    filterEntity: string;
    filterBtn: string;
    whenCol: string;
    actionCol: string;
    entityCol: string;
    userCol: string;
  };
}

export default function AuditViewer({ common, texts }: Props) {
  const [entries, setEntries] = useState<AuditRow[]>([]);
  const [entity, setEntity] = useState('');
  const [loading, setLoading] = useState(true);

  const load = async (filterEntity = '') => {
    setLoading(true);
    const qs = filterEntity.trim()
      ? `?entity=${encodeURIComponent(filterEntity.trim())}&limit=50`
      : '?limit=50';
    const res = await adminRequest<{ entries: AuditRow[] }>(`/api/admin/audit${qs}`);
    setLoading(false);
    if (res.ok) setEntries(res.data.entries);
  };

  useEffect(() => {
    void load();
  }, []);

  const handleFilter = (e: SubmitEvent) => {
    e.preventDefault();
    void load(entity);
  };

  return (
    <div style={{ display: 'grid', gap: '20px' }}>
      <form class="panel-actions" onSubmit={handleFilter}>
        <label for="audit-entity">{texts.filterEntity}</label>
        <input
          id="audit-entity"
          type="text"
          value={entity}
          onInput={(e) => setEntity(e.currentTarget.value)}
        />
        <button type="submit" class="panel-btn panel-btn-ghost">
          {texts.filterBtn}
        </button>
      </form>

      {loading ? (
        <p class="panel-muted">{common.loading}</p>
      ) : entries.length === 0 ? (
        <p class="panel-muted">{common.empty}</p>
      ) : (
        <div class="panel-table-wrap">
          <table class="panel-table">
            <thead>
              <tr>
                <th>{texts.whenCol}</th>
                <th>{texts.actionCol}</th>
                <th>{texts.entityCol}</th>
                <th>{texts.userCol}</th>
              </tr>
            </thead>
            <tbody>
              {entries.map((entry) => (
                <tr key={entry.id}>
                  <td>{formatDateTimeEs(entry.created_at)}</td>
                  <td class="panel-mono">{entry.action}</td>
                  <td class="panel-mono">
                    {entry.entity}
                    {entry.entity_id ? ` #${entry.entity_id}` : ''}
                  </td>
                  <td class="panel-mono">{entry.user_id ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
