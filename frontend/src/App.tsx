import { BatchView } from './BatchView';
import { EscalationView } from './EscalationView';
import { SessionManager } from './SessionManager';
import { ScanView } from './scan/ScanView';
import { useScan } from './scan/useScan';
import { navigate, usePath } from './ui/route';
import { Shell } from './ui/Shell';
import { useHealth } from './ui/useHealth';

export default function App() {
  const path = usePath();
  const health = useHealth();
  const scan = useScan();

  const screen = path === '/app/batch' ? <div className="panel"><BatchView onNavigateEscalation={() => navigate('/app/cases')} /></div>
    : path === '/app/cases' ? <div className="panel"><EscalationView /></div>
    : path === '/app/sessions' ? <div className="panel"><SessionManager /></div>
    : <ScanView scan={scan} health={health} />;

  return <Shell path={path === '/' ? '/app' : path} health={health}>{screen}</Shell>;
}
