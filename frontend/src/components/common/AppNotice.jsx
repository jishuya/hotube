import { useEffect, useRef, useState } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { acknowledgeNotice, getUnreadNotice } from '../../services/pushApi';
import { lockBodyScroll } from '../../utils/bodyScrollLock';

export function NoticeDialog({ title = '호튜브 안내', isErrorNotice = false, message, onClose }) {
  const dialog = useRef(null);
  useEffect(() => {
    const element = dialog.current;
    const unlock = lockBodyScroll();
    element.showModal();
    return () => {
      element.close();
      unlock();
    };
  }, []);

  return (
    <dialog ref={dialog} aria-labelledby="notice-title" aria-describedby="notice-message"
      onCancel={(event) => { event.preventDefault(); onClose(); }}
      onKeyDown={(event) => event.stopPropagation()}
      className="m-auto max-h-[80dvh] w-[calc(100%-3rem)] max-w-sm rounded-3xl bg-surface p-6 text-center text-text-primary shadow-xl backdrop:bg-black/50 backdrop:backdrop-blur-sm">
      <div className="mx-auto flex size-12 items-center justify-center rounded-full bg-primary/10 text-primary">
        <svg viewBox="0 0 24 24" className="size-7" fill="currentColor" aria-hidden="true">
          {isErrorNotice ? (
            <path fillRule="evenodd" d="M12 2a10 10 0 1 0 0 20 10 10 0 1 0 0-20Zm-1 5h2v7h-2V7Zm0 9h2v2h-2v-2Z" />
          ) : (
            <path d="M12 21 10.5 19.65C5.2 14.85 2 11.95 2 8.4A5.4 5.4 0 0 1 7.5 3 6 6 0 0 1 12 5.1 6 6 0 0 1 16.5 3 5.4 5.4 0 0 1 22 8.4c0 3.55-3.2 6.45-8.5 11.25Z" />
          )}
        </svg>
      </div>
      <h2 id="notice-title" className="mt-3 text-xl font-bold">{isErrorNotice ? '호튜브 오류 안내' : title}</h2>
      <p id="notice-message" className="mt-3 whitespace-pre-wrap break-keep text-base leading-relaxed [overflow-wrap:anywhere]">{message}</p>
      <button type="button" onClick={onClose} className="mt-6 w-full rounded-full bg-primary py-3 font-bold text-white">확인</button>
    </dialog>
  );
}

function MemberNotice() {
  const [notice, setNotice] = useState(null);
  const request = useRef(0);

  useEffect(() => {
    let active = true;
    const refresh = async () => {
      if (document.hidden) return;
      const version = ++request.current;
      try {
        const data = await getUnreadNotice();
        if (active && version === request.current) setNotice(data.notice);
      } catch (error) {
        console.error('안내 조회 실패', error);
      }
    };
    refresh();
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('focus', refresh);
    const interval = window.setInterval(refresh, 15_000);
    return () => {
      active = false;
      request.current += 1;
      document.removeEventListener('visibilitychange', refresh);
      window.removeEventListener('focus', refresh);
      window.clearInterval(interval);
    };
  }, []);

  if (!notice) return null;
  const dismiss = () => {
    request.current += 1;
    setNotice(null);
    acknowledgeNotice(notice.id).catch((error) => console.error('안내 확인 실패', error));
  };
  return <NoticeDialog isErrorNotice={notice.isErrorNotice} message={notice.message} onClose={dismiss} />;
}

export default function AppNotice() {
  const { user } = useAuth();
  return user && <MemberNotice key={user.id} />;
}
