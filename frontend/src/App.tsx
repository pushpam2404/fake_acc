import { BatchView } from './BatchView';
import { useBatch } from './batch/useBatch';
import { EscalationView } from './EscalationView';
import { Front } from './front/Front';
import { SessionManager } from './SessionManager';
import { ScanView } from './scan/ScanView';
import { useScan } from './scan/useScan';
import { usePath } from './ui/route';
import { Shell } from './ui/Shell';
import { useHealth } from './ui/useHealth';

export default function App() {
  const path = usePath();
  const health = useHealth();
  const scan = useScan();
  const batch = useBatch();

  if (path === '/') { return <Front scan={scan} health={health} />; }

  const screen = path === '/app/batch' ? <BatchView batch={batch} />
    : path === '/app/cases' ? <EscalationView />
    : path === '/app/sessions' ? <SessionManager />
    : <ScanView scan={scan} health={health} />;

  return <Shell path={path} health={health}>{screen}</Shell>;
}
