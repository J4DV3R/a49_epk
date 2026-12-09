import { useEffect, useState } from 'preact/hooks';
import { adminRequest } from './api';
import { CONTENT_CHANGED_EVENT, formatDateTimeEs } from './clientText';

export interface PublishBannerTexts {
  pending: string;
  upToDate: string;
  lastPublish: string;
  never: string;
  publishNow: string;
  publishing: string;
  publishedOk: string;
  throttled: string;
  failed: string;
}

interface PublishStatusPayload {
  lastPublishAt: string | null;
  lastChangeAt: string | null;
  pendingChanges: boolean;
  nextPublishAt: string | null;
}

interface Props {
  csrfToken: string;
  texts: PublishBannerTexts;
}

export default function PublishBanner({ csrfToken, texts }: Props) {
  const [status, setStatus] = useState<PublishStatusPayload | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const refresh = async () => {
    const res = await adminRequest<PublishStatusPayload>('/api/admin/publish');
    if (res.ok) setStatus(res.data);
  };

  useEffect(() => {
    void refresh();
    const onChanged = () => {
      void refresh();
    };
    window.addEventListener(CONTENT_CHANGED_EVENT, onChanged);
    return () => window.removeEventListener(CONTENT_CHANGED_EVENT, onChanged);
  }, []);

  const triggerPublish = async () => {
    setBusy(true);
    setNotice(null);
    const res = await adminRequest<{ ok: boolean; at: string }>('/api/admin/publish', {
      method: 'POST',
      csrfToken,
    });
    setBusy(false);
    if (res.ok) {
      setNotice(texts.publishedOk);
      await refresh();
      return;
    }
    setNotice(res.code === 'rate_limited' ? texts.throttled : texts.failed);
  };

  const pending = Boolean(status?.pendingChanges);
  const formattedLast = status?.lastPublishAt
    ? formatDateTimeEs(status.lastPublishAt)
    : texts.never;

  return (
    <div class="panel-banner" data-pending={pending ? 'true' : 'false'}>
      <div>
        <strong>{pending ? texts.pending : texts.upToDate}</strong>
        <p class="panel-muted" style={{ margin: '4px 0 0' }}>
          {texts.lastPublish}: {formattedLast}
        </p>
        {notice && (
          <p class="panel-muted" role="status" style={{ margin: '4px 0 0' }}>
            {notice}
          </p>
        )}
      </div>
      <button type="button" class="panel-btn" disabled={busy} onClick={triggerPublish}>
        {busy ? texts.publishing : texts.publishNow}
      </button>
    </div>
  );
}
