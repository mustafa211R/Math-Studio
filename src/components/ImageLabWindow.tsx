import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

/** Button that opens public/image-lab.html in a window inside the app. */
export const ImageLabWindow: React.FC<{ lang: 'ar' | 'en'; onInsertText?: (text: string) => void }> = ({ lang, onInsertText }) => {
  const [open, setOpen] = useState(false);
  const frame = useRef<HTMLIFrameElement>(null);
  const ar = lang === 'ar';
  useEffect(() => {
    const receive = (e: MessageEvent) => {
      if (e.source === frame.current?.contentWindow && e.data?.type === 'image-lab-insert') onInsertText?.(String(e.data.text));
    };
    window.addEventListener('message', receive);
    return () => window.removeEventListener('message', receive);
  }, [onInsertText]);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="m-2 px-3 py-1 rounded border cursor-pointer font-bold">{ar ? 'معالجة الصور' : 'Image Processing'}</button>
      {open && createPortal(
        <div style={{ position: 'fixed', inset: 0, paddingTop: 'env(safe-area-inset-top)', paddingBottom: 'env(safe-area-inset-bottom)', zIndex: 9000, display: 'flex', flexDirection: 'column', background: '#15181d', border: '1px solid #555', borderRadius: 8, overflow: 'hidden' }}>
          <button type="button" onClick={() => setOpen(false)} style={{ alignSelf: 'flex-end', color: '#fff', padding: '4px 12px', cursor: 'pointer' }}>✕ {ar ? 'إغلاق' : 'Close'}</button>
          <iframe ref={frame} title="Image Lab" src={`${import.meta.env.BASE_URL}image-lab.html?lang=${lang}`} style={{ flex: 1, border: 0, width: '100%' }} />
        </div>, document.body)}
    </>
  );
};
