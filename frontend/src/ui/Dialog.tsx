import { useEffect, useRef } from 'react';
import type { ReactNode } from 'react';
import { X } from 'lucide-react';

/** Native modal dialog: focus trap and Escape come from the platform. Mount it to open it. */
export function Dialog({ title, onClose, drawer = false, children }: { title: ReactNode; onClose: () => void; drawer?: boolean; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current;
    el?.showModal();
    return () => el?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className={drawer ? 'dialog dialog-drawer' : 'dialog'}
      onCancel={(e) => { e.preventDefault(); onClose(); }}
      onClick={(e) => { if (e.target === ref.current) { onClose(); } }}
    >
      <div className="dialog-head">
        <div>{title}</div>
        <button type="button" className="btn btn-s" aria-label="Close" onClick={onClose}><X size={16} /></button>
      </div>
      <div className="dialog-body">{children}</div>
    </dialog>
  );
}
