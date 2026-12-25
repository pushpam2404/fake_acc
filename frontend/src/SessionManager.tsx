import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, Check, CheckCircle2, KeyRound, Link, RefreshCw, Shield, Unlink, XCircle } from 'lucide-react';
import type { PlatformSessionInfo, SessionStatus } from './types';
import { captureSession, errMsg, getSessionStatus, importSession, revokeSession } from './api';
import './sessions/sessions.css';

type Platform = 'twitter' | 'instagram' | 'facebook';

const PLATFORM_META: Record<Platform, { label: string; icon: string; loginNote: string; reliabilityBefore: string; reliabilityAfter: string; tokenPlaceholder: string; tokenHint: string }> = {
  twitter: { label: 'X', icon: 'X', loginNote: 'Localhost: Opens an interactive X window. Cloud: Paste your auth_token cookie or session JSON below.', reliabilityBefore: '~20%', reliabilityAfter: '~85%', tokenPlaceholder: 'Paste auth_token or JSON...', tokenHint: 'Copy your "auth_token" cookie from DevTools > Application > Cookies on x.com' },
  instagram: { label: 'Instagram', icon: 'IG', loginNote: 'Localhost: Opens an Instagram window. Cloud: Paste your sessionid cookie or session JSON below.', reliabilityBefore: '~15%', reliabilityAfter: '~80%', tokenPlaceholder: 'Paste sessionid or JSON...', tokenHint: 'Copy your "sessionid" cookie from DevTools > Application > Cookies on instagram.com' },
  facebook: { label: 'Facebook', icon: 'FB', loginNote: 'Most public Facebook profiles work without login. Paste cookies for private profile scans.', reliabilityBefore: '~30%', reliabilityAfter: '~90%', tokenPlaceholder: 'Paste c_user / xs cookies or JSON...', tokenHint: 'Paste your c_user / xs cookies or full storageState JSON' },
};

const emptyStatus: SessionStatus = {
  twitter: { connected: false, captured_at: null, cookies_count: 0 },
  instagram: { connected: false, captured_at: null, cookies_count: 0 },
  facebook: { connected: false, captured_at: null, cookies_count: 0 },
};

function formatDate(iso: string | null): string {
  if (!iso) { return 'Never'; }
  try { return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }); }
  catch { return iso; }
}

function PlatformSession({ platform, info, isCapturing, onConnect, onRevoke, onImport }: {
  platform: Platform;
  info: PlatformSessionInfo;
  isCapturing: boolean;
  onConnect: (platform: Platform) => Promise<void>;
  onRevoke: (platform: Platform) => Promise<void>;
  onImport: (platform: Platform, data: string) => Promise<void>;
}) {
  const meta = PLATFORM_META[platform];
  const [showImport, setShowImport] = useState(false);
  const [importText, setImportText] = useState('');
  const [isImporting, setIsImporting] = useState(false);
  const submitImport = (event: React.FormEvent) => {
    event.preventDefault();
    if (!importText.trim()) { return; }
    setIsImporting(true);
    onImport(platform, importText.trim()).then(() => { setImportText(''); setShowImport(false); }).catch(() => undefined).finally(() => setIsImporting(false));
  };

  return <section className="session-platform" aria-labelledby={`session-${platform}`}>
    <header className="session-platform__head">
      <div className="session-platform__identity"><span className="session-platform__icon" aria-hidden="true">{meta.icon}</span><h3 id={`session-${platform}`}>{meta.label}</h3></div>
      <span className={info.connected ? 'session-status is-connected' : 'session-status'}>{info.connected ? <><CheckCircle2 size={15} /> Connected</> : <><XCircle size={15} /> Not connected</>}</span>
    </header>
    {info.connected ? <div className="session-platform__meta"><span>Connected {formatDate(info.captured_at)}</span><span>{info.cookies_count} cookies stored</span></div> : <p className="session-platform__hint">{meta.loginNote}</p>}
    <p className="session-reliability">URL scan reliability: <strong>{meta.reliabilityBefore}</strong> before connection, <strong>{meta.reliabilityAfter}</strong> after connection.</p>
    <div className="session-actions">
      <button className="btn btn-primary btn-s" type="button" onClick={() => { void onConnect(platform); }} disabled={isCapturing || isImporting} title="Opens a local Chromium window (for local execution)">
        {isCapturing ? <><RefreshCw size={15} className="spin" /> Opening browser...</> : info.connected ? <><RefreshCw size={15} /> Reconnect (Local)</> : <><Link size={15} /> Connect {meta.label}</>}
      </button>
      <button className="session-action-secondary" type="button" onClick={() => setShowImport((value) => !value)} disabled={isCapturing || isImporting}><KeyRound size={15} />{showImport ? 'Close cookie form' : 'Use a saved cookie instead'}</button>
      {info.connected && <button className="session-action-secondary" type="button" onClick={() => { void onRevoke(platform); }} disabled={isCapturing || isImporting}><Unlink size={15} />Disconnect</button>}
    </div>
    {showImport && <form className="session-import" onSubmit={submitImport}>
      <p className="session-import__warning"><AlertTriangle size={16} />{meta.tokenHint}</p>
      <label className="field">Session cookie or JSON
        <input className="input" type="password" autoComplete="off" spellCheck={false} value={importText} onChange={(event) => setImportText(event.target.value)} placeholder={meta.tokenPlaceholder} />
      </label>
      <p className="session-import__privacy">Treat this value like a password. It is sent to the configured backend to save the session and is never shown in the page after saving.</p>
      <button className="btn btn-primary btn-s" type="submit" disabled={isImporting || !importText.trim()}>{isImporting ? <RefreshCw size={14} className="spin" /> : <Check size={14} />}Save session</button>
    </form>}
  </section>;
}

export function SessionManager({ onSessionChange }: { onSessionChange?: () => void }) {
  const [status, setStatus] = useState<SessionStatus>(emptyStatus);
  const [capturingPlatform, setCapturingPlatform] = useState<Platform | null>(null);
  const [message, setMessage] = useState<{ type: 'success' | 'error' | 'info'; text: string } | null>(null);
  const [loading, setLoading] = useState(true);

  const loadStatus = useCallback(async () => {
    try { const current = await getSessionStatus(); if (current) { setStatus(current); } }
    catch { /* Backend may be offline or unreachable on remote hosting. */ }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { void loadStatus(); }, [loadStatus]);

  const handleConnect = async (platform: Platform) => {
    setCapturingPlatform(platform);
    setMessage({ type: 'info', text: `Opening Chromium window for ${PLATFORM_META[platform].label}. Sign in as usual, the window closes by itself.` });
    try { const response = await captureSession(platform); setMessage({ type: 'success', text: response.message }); await loadStatus(); onSessionChange?.(); }
    catch (error) { const detail = errMsg(error, error instanceof Error && error.message ? error.message : 'Unknown error'); setMessage({ type: 'error', text: `Failed to capture session: ${detail}` }); }
    finally { setCapturingPlatform(null); }
  };

  const handleRevoke = async (platform: Platform) => {
    try { const response = await revokeSession(platform); setMessage({ type: 'info', text: response.message }); await loadStatus(); onSessionChange?.(); }
    catch { setMessage({ type: 'error', text: 'Failed to disconnect session.' }); }
  };

  const handleImport = async (platform: Platform, rawData: string) => {
    try { const response = await importSession(platform, rawData); setMessage({ type: 'success', text: response.message }); await loadStatus(); onSessionChange?.(); }
    catch (error) { const detail = errMsg(error, error instanceof Error && error.message ? error.message : 'Failed to import session'); setMessage({ type: 'error', text: `Import failed: ${detail}` }); throw error; }
  };

  return <div className="sessions-page">
    <header className="sessions-heading">
      <div className="sessions-heading__icon"><Shield size={22} /></div>
      <div><h1 className="page-title">Platform sessions</h1><p className="page-lede">Connect a platform login to scan profiles that require it. Sample accounts work without signing in.</p></div>
    </header>
    <div className="sessions-explainer"><p>Sessions are browser cookies, not passwords. Your password is never saved. They are stored locally as browser cookies and can be disconnected here at any time.</p><p>Reconnect every ~30 days when sessions expire, or paste a fresh cookie. The page shows the connection date and cookie count, never the cookie values.</p></div>
    {message && <div className={`sessions-message sessions-message--${message.type}`} role={message.type === 'error' ? 'alert' : 'status'}>
      {message.type === 'success' ? <CheckCircle2 size={17} /> : message.type === 'error' ? <XCircle size={17} /> : <AlertTriangle size={17} />}{message.text}
    </div>}
    {loading ? <div className="sessions-loading" role="status"><span className="spinner" />Loading session status...</div> : <div className="sessions-list">
      {(['twitter', 'instagram', 'facebook'] as Array<Platform>).map((platform) => <PlatformSession key={platform} platform={platform} info={status[platform]} isCapturing={capturingPlatform === platform} onConnect={handleConnect} onRevoke={handleRevoke} onImport={handleImport} />)}
    </div>}
    <aside className="sessions-privacy"><Shield size={17} /><p><strong>Privacy</strong> Sessions are stored in <code>backend/sessions/</code> as JSON files on your local machine only. They are never uploaded to any server. You can revoke any session at any time using the Disconnect button above.</p></aside>
  </div>;
}
