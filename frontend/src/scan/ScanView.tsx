import { MediaAuditView } from '../MediaAuditView';
import { Toasts } from '../ui/Toast';
import type { Health } from '../ui/useHealth';
import { Inputs } from './Inputs';
import type { Scan } from './useScan';
import { Verdict } from './Verdict';
import './scan.css';

export function ScanView({ scan, health }: { scan: Scan; health: Health }) {
  const current = scan.scored && !scan.stale ? scan.scored : null;
  const result = current?.result;
  // The answer takes the whole window; the form is one press away.
  const folded = scan.busy !== null || (current !== null && !scan.editing);
  return (
    <div className="scan" data-folded={folded || undefined}>
      {!folded && <Inputs scan={scan} />}
      <Verdict scan={scan} health={health} />
      {current && result && (
        <div className="scan-extras">
          <MediaAuditView
            contentAnalysis={result.content_analysis}
            posts={result.posts}
            avatarUrl={result.avatar_url}
            bio={result.bio}
            externalUrl={result.external_url}
            username={result.username}
          />
        </div>
      )}
      <Toasts toasts={scan.toasts.toasts} onDismiss={scan.toasts.dismiss} />
    </div>
  );
}
