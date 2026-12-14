import NoticeSettings from './NoticeSettings';
import { useEffect, useState } from 'react';
import { Icon } from '@iconify/react';
import { getDeveloperMode, saveDeveloperMode } from '../../services/pushApi';

export default function DeveloperModeSettings() {
  const [enabled, setEnabled] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);

  useEffect(() => {
    let active = true;
    getDeveloperMode().then((data) => {
      if (active) setEnabled(data.enabled);
    }).catch((failure) => {
      if (active) setError(failure.message);
    });
    return () => { active = false; };
  }, []);

  const toggle = async () => {
    if (busy || enabled === null) return;
    setBusy(true);
    setError('');
    try {
      const saved = await saveDeveloperMode(!enabled);
      setEnabled(saved.enabled);
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={`border-b border-border px-5 py-4 ${enabled ? 'bg-orange-100/60 dark:bg-orange-500/10' : ''}`}>
      <div className="flex items-center gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
          <Icon icon="mdi:code-braces" className="text-xl" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold">개발자 모드 {enabled ? '켜짐' : ''}</p>
          <p className="mt-1 text-xs text-text-secondary">내 작업의 자동 알림을 끕니다.</p>
        </div>
        <button type="button" role="switch" aria-label="개발자 모드" aria-checked={enabled === true}
          disabled={busy || sending || enabled === null} onClick={toggle}
          className={`shrink-0 rounded-full px-4 py-2 text-sm font-bold disabled:opacity-50 ${enabled ? 'bg-orange-600 text-white' : 'bg-primary/10 text-primary'}`}>
          {busy ? '저장 중' : enabled === null ? '불러오는 중' : enabled ? 'ON' : 'OFF'}
        </button>
      </div>
      {enabled && <NoticeSettings busy={busy || sending} setSending={setSending} />}
      {error && <p role="alert" className="mt-2 text-xs text-error">{error}</p>}
    </div>
  );
}
