import type { ReactNode } from 'react';
import { AlertTriangle } from 'lucide-react';
import { NEUTRAL_RADII } from '../shape/geometry';
import { FormMark } from '../shape/Form';

export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="state">
      <FormMark radii={NEUTRAL_RADII} size={72} className="muted" />
      <h3>{title}</h3>
      {children && <p>{children}</p>}
    </div>
  );
}

export function LoadingState({ label }: { label: string }) {
  return (
    <div className="state" role="status">
      <FormMark radii={[0.9, 0.5, 0.8, 0.55, 0.85, 0.6]} size={72} className="pulse" />
      <p>{label}</p>
    </div>
  );
}

export function ErrorNote({ children }: { children: ReactNode }) {
  return (
    <div className="alert" role="alert">
      <AlertTriangle size={18} />
      <div>{children}</div>
    </div>
  );
}
