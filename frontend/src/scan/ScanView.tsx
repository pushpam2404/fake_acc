import { MediaAuditView } from '../MediaAuditView';
import { NetworkGraph } from '../NetworkGraph';
import { axisRadii } from '../shape/geometry';
import { Toasts } from '../ui/Toast';
import type { Health } from '../ui/useHealth';
import { Inputs } from './Inputs';
import type { Scan } from './useScan';
import { Verdict } from './Verdict';
import './scan.css';

export function ScanView({ scan, health }: { scan: Scan; health: Health }) {
  const result = scan.scored && !scan.stale ? scan.scored.result : null;
  return (
    <div className="scan">
      <Inputs scan={scan} />
      <Verdict scan={scan} health={health} />
      {result && (
        <div className="scan-extras">
          <MediaAuditView
            contentAnalysis={result.content_analysis}
            posts={result.posts}
            avatarUrl={result.avatar_url}
            bio={result.bio}
            externalUrl={result.external_url}
            username={result.username}
          />
          {result.network_graph && <NetworkGraph data={result.network_graph} targetRadii={scan.scored && axisRadii(scan.scored.features, scan.scored.platform)} />}
        </div>
      )}
      <Toasts toasts={scan.toasts.toasts} onDismiss={scan.toasts.dismiss} />
    </div>
  );
}
