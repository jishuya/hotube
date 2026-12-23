import { useEffect, useRef, useState } from 'react';
import {
  getNoticeSettings, publishNotice, sendManualMediaNotification, withdrawNotice,
} from '../../services/pushApi';
import { NoticeDialog } from './AppNotice';
import CustomSelect from './CustomSelect';

const FAMILIES = { all: '모든 구성원', dad: '아빠가족', mom: '엄마가족', couple: '부부' };
const PRESETS = [
  { id: 'like', label: '좋아요 부탁', message: '좋아요를 눌러주시면 호튜브 앱에 큰 도움이 됩니다.\n마음에 드는 사진과 영상에 좋아요를 꼭 눌러주세요!' },
  { id: 'media', label: '새 미디어 알림', message: '👶🏻호튜브에 새로운 사진 또는 영상이 올라왔어요' },
  { id: 'error', label: '오류 안내', message: '현재 호튜브에 오류가 있어 일부 기능이 원활하게 작동하지 않을 수 있어요.\n불편을 드려 죄송합니다. 잠시 후 다시 시도해 주세요.' },
];

export default function NoticeSettings({ busy, setSending }) {
  const [notices, setNotices] = useState([]);
  const [templates, setTemplates] = useState([]);
  const [ready, setReady] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [revision, setRevision] = useState(0);
  const [groups, setGroups] = useState(['all']);
  const [channel, setChannel] = useState('popup');
  const [templateId, setTemplateId] = useState(PRESETS[0].id);
  const [draft, setDraft] = useState(PRESETS[0].message);
  const [preview, setPreview] = useState(false);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const pendingRequest = useRef(null);
  const message = draft.trim();
  const options = [...PRESETS, ...templates];
  const isErrorNotice = templateId === 'error';
  const popup = channel === 'popup';
  const replaces = notices.some((item) => (item.message !== message || Boolean(item.isErrorNotice) !== isErrorNotice) && item.groups.some((group) => groups.includes(group)));

  useEffect(() => {
    let active = true;
    getNoticeSettings().then((data) => {
      if (!active) return;
      setTemplates(data.templates);
      setNotices(data.notices);
      setReady(true);
    }).catch((failure) => {
      if (active) setLoadError(failure.message);
    });
    return () => { active = false; };
  }, [revision]);

  const reloadSettings = () => {
    setReady(false);
    setLoadError('');
    setRevision((value) => value + 1);
  };

  const resetFeedback = () => {
    setError('');
    setStatus('');
  };

  const run = async (action) => {
    if (busy) return;
    setSending(true);
    resetFeedback();
    try {
      await action();
    } catch (failure) {
      setError(failure.message);
    } finally {
      setSending(false);
    }
  };

  const withdraw = (id) => run(async () => {
    await withdrawNotice(id);
    setNotices((items) => items.filter((item) => item.id !== id));
    setStatus('팝업 게시를 중단했습니다.');
  });

  const send = () => run(async () => {
    if (popup) {
      const { updated } = await publishNotice(message, groups, isErrorNotice);
      setStatus(updated ? '선택한 가족에게 팝업을 게시했습니다.' : '이미 같은 팝업이 게시되어 있습니다.');
      reloadSettings();
      return;
    }
    // Reuse the request ID if the same delivery is retried after a network error.
    const key = JSON.stringify([[...groups].sort(), message, isErrorNotice]);
    if (pendingRequest.current?.key !== key) pendingRequest.current = { key, id: crypto.randomUUID() };
    const result = await sendManualMediaNotification(groups, pendingRequest.current.id, message, isErrorNotice);
    pendingRequest.current = null;
    setStatus(result.recipients === 0
      ? '선택한 가족에 본인을 제외한 회원이 없습니다.'
      : `${result.recipients}명에게 앱 알림을 등록했습니다. 푸시 ${result.sent}대 성공, ${result.failed}대 실패`);
  });

  return (
    <section className="mt-4 rounded-xl border border-border bg-surface p-4 text-sm">
      <h3 className="font-bold">회원 알림 보내기</h3>
      <fieldset disabled={busy} onChange={resetFeedback} className="mt-4 min-w-0">
        <fieldset className="flex flex-wrap gap-x-4 gap-y-2">
          <legend className="mb-2 text-xs font-semibold text-text-secondary">받을 가족</legend>
          {Object.entries(FAMILIES).map(([value, label]) => (
            <label key={value} className="flex cursor-pointer items-center gap-1.5 py-1 font-semibold">
              <input type="checkbox" checked={groups.includes(value)}
                onChange={({ target }) => setGroups((current) => {
                  if (!target.checked) return current.filter((group) => group !== value);
                  return value === 'all' ? ['all'] : [...current.filter((group) => group !== 'all'), value];
                })}
                className="rounded border-border text-primary focus:ring-primary" />
              {label}
            </label>
          ))}
        </fieldset>
        <fieldset className="mt-4 flex flex-wrap gap-x-4 gap-y-2">
          <legend className="mb-2 text-xs font-semibold text-text-secondary">전달 방식</legend>
          {[['popup', '앱 접속 시 팝업'], ['push', '앱 알림 및 푸시']].map(([value, label]) => (
            <label key={value} className="flex cursor-pointer items-center gap-1.5 py-1 font-semibold">
              <input type="radio" name="notification-channel" value={value} className="border-border text-primary focus:ring-primary"
                checked={channel === value} onChange={() => setChannel(value)} />
              {label}
            </label>
          ))}
        </fieldset>
        <label htmlFor="notice-template" className="mt-4 block text-xs font-semibold text-text-secondary">알림 문구</label>
        <div className="mt-2">
          <CustomSelect
            id="notice-template"
            value={templateId}
            options={[
              { value: '', label: '직접 작성' },
              ...options.map(({ id, label, message }) => ({ value: id, label: label || message })),
            ]}
            onChange={({ target }) => {
              resetFeedback();
              setTemplateId(target.value);
              setDraft(options.find((item) => item.id === target.value)?.message || '');
            }}
            className="!bg-background"
            menuClassName="!bg-surface"
          />
        </div>
        <textarea id="notice-draft" aria-label="알림 내용" rows={5} maxLength={500} value={draft}
          onChange={(event) => setDraft(event.target.value)} placeholder="알림 내용을 입력해 주세요."
          className="mt-2 w-full rounded-xl border-border bg-background p-3 text-sm focus:border-primary focus:ring-primary" />
        <p className="text-right text-xs text-text-secondary">{draft.length}/500</p>
        <div className="mt-3 flex gap-2 font-bold">
          <button type="button" disabled={!message} onClick={() => setPreview(true)}
            className="rounded-full bg-primary/10 px-4 py-2.5 text-primary disabled:opacity-50">미리보기</button>
          <button type="button" disabled={!ready || !message || !groups.length} onClick={send}
            className="flex-1 rounded-full bg-primary px-3 py-2.5 text-white disabled:opacity-50">
            {busy ? '처리 중…' : popup ? (replaces ? '팝업 교체' : '팝업 게시') : '알림 발송'}
          </button>
        </div>
      </fieldset>
      {loadError && (
        <div role="alert" className="mt-2 text-xs text-error">
          {loadError}
          <button type="button" onClick={reloadSettings} className="ml-2 py-2 font-bold underline">다시 시도</button>
        </div>
      )}
      {status && <p role="status" className="mt-2 text-xs font-semibold text-primary">{status}</p>}
      {error && <p role="alert" className="mt-2 text-xs text-error">{error}</p>}
      {popup && notices.map((item) => (
        <div key={item.id} className="mt-3 rounded-lg bg-primary/5 p-3 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="font-bold">{item.groups.map((group) => FAMILIES[group]).join(' · ')} 게시 중</span>
            <button type="button" disabled={busy || !ready} onClick={() => withdraw(item.id)} className="shrink-0 py-2 font-semibold text-error">게시 중단</button>
          </div>
          <p className="whitespace-pre-wrap break-words">{item.message}</p>
        </div>
      ))}
      {preview && (
        <NoticeDialog
          isErrorNotice={isErrorNotice}
          title={!popup && message === PRESETS[1].message ? '새로운 추억이 등록됐어요' : '호튜브 안내'}
          message={message}
          onClose={() => setPreview(false)}
        />
      )}
    </section>
  );
}
