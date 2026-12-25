import { useCallback, useState } from 'react';
import { AlertTriangle, Check, X } from 'lucide-react';

export interface Toast { id: number; message: string; type: 'success' | 'error' | 'info' }

export function useToasts() {
  const [toasts, setToasts] = useState<Array<Toast>>([]);
  const dismiss = useCallback((id: number) => setToasts((prev) => prev.filter((t) => t.id !== id)), []);
  const push = useCallback((message: string, type: Toast['type'] = 'info') => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { id, message, type }]);
    window.setTimeout(() => dismiss(id), 4000);
  }, [dismiss]);
  return { toasts, push, dismiss };
}

export function Toasts({ toasts, onDismiss }: { toasts: Array<Toast>; onDismiss: (id: number) => void }) {
  return (
    <div className="toasts" role="status">
      {toasts.map((t) => (
        <div key={t.id} className="toast">
          {t.type === 'error' ? <AlertTriangle size={16} /> : <Check size={16} />}
          <span>{t.message}</span>
          <button type="button" aria-label="Dismiss" onClick={() => onDismiss(t.id)}><X size={14} /></button>
        </div>
      ))}
    </div>
  );
}
