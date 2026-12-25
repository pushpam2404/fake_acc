import { useEffect, useState } from 'react';
import { checkHealth } from '../api';

export type Health = 'checking' | 'waking' | 'ready' | 'unreachable';

/** The free backend sleeps when idle, so keep asking for about two minutes before giving up. */
export function useHealth(): Health {
  const [health, setHealth] = useState<Health>('checking');
  useEffect(() => {
    let timer = 0;
    let tries = 0;
    let stopped = false;
    const ping = async () => {
      const next: Health = await checkHealth().then(
        () => 'ready' as const,
        () => (++tries < 15 ? 'waking' as const : 'unreachable' as const),
      );
      if (stopped) { return; }
      setHealth(next);
      if (next === 'waking') { timer = window.setTimeout(() => void ping(), 4000); }
    };
    void ping();
    return () => { stopped = true; window.clearTimeout(timer); };
  }, []);
  return health;
}
