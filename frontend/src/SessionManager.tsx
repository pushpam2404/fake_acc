import { useCallback, useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { captureSession, errMsg, getSessionStatus, importSession, revokeSession } from './api';
import type { PlatformSessionInfo, SessionStatus } from './types';
import { Check, Link, RefreshCw, Unlink } from 'lucide-react';
import { PRESET_ACCOUNTS } from './presets';
import { axisRadii } from './shape/geometry';
import { FormMark } from './shape/Form';
import './sessions/sessions.css';

type Platform = 'twitter' | 'instagram' | 'facebook';

const PLATFORM_META: Record<Platform, { label: string; loginNote: string; tokenPlaceholder: string; tokenHint: string }> = {
  twitter: { label: 'X', loginNote: 'Connect opens an X sign-in window. A saved login may help when a profile needs sign-in.', tokenPlaceholder: 'Paste a cookie or exported login data', tokenHint: 'Copy the auth_token cookie from X site data, or paste login data exported from your browser.' },
  instagram: { label: 'Instagram', loginNote: 'Connect opens an Instagram sign-in window. A saved login may help when a profile needs sign-in.', tokenPlaceholder: 'Paste a cookie or exported login data', tokenHint: 'Copy the sessionid cookie from Instagram site data, or paste login data exported from your browser.' },
  facebook: { label: 'Facebook', loginNote: 'Public profiles can be checked without a login. Connect for profiles that require sign-in.', tokenPlaceholder: 'Paste cookies or exported login data', tokenHint: 'Paste the c_user and xs cookies, or login data exported from your browser.' },
};

const SPAM_SHAPE = axisRadii(PRESET_ACCOUNTS[0].features, 'twitter');

const emptyStatus: SessionStatus = {
  twitter: { connected: false, captured_at: null, cookies_count: 0 },
  instagram: { connected: false, captured_at: null, cookies_count: 0 },
  facebook: { connected: false, captured_at: null, cookies_count: 0 },
  can_connect: true,
};

/** Outlives the screen, so coming back shows the last known state while it is checked again. */
let kept: SessionStatus | null = null;

function formatDate(iso: string | null): string {
  if (!iso) { return 'Never'; }
  try { return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }); }
  catch { return iso; }
}

function PlatformRow({ platform, info, isCapturing, onConnect, onRevoke, onImport }: {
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
  const submitImport = (event: FormEvent) => {
    event.preventDefault();
    if (!importText.trim()) { return; }
    setIsImporting(true);
    onImport(platform, importText.trim()).then(() => { setImportText(''); setShowImport(false); }).catch(() => undefined).finally(() => setIsImporting(false));
  };

  return <li className="login-row">
    <div className="login-row__main">
      <div className="login-row__identity"><h2 id={`login-${platform}`}>{meta.label}</h2><span className={info.connected ? 'login-state is-connected' : 'login-state'}>{info.connected ? 'Connected' : 'Not connected'}</span></div>
      <p className="login-row__note">{info.connected ? `Connected ${formatDate(info.captured_at)}. ${info.cookies_count} cookies saved.` : meta.loginNote}</p>
      <div className="login-row__actions">
        <button className="btn btn-primary btn-s" type="button" onClick={() => { void onConnect(platform); }} disabled={isCapturing || isImporting}>
          {isCapturing ? <><RefreshCw size={15} className="spin" /> Opening sign-in...</> : info.connected ? <><RefreshCw size={15} /> Reconnect {meta.label}</> : <><Link size={15} /> Connect {meta.label}</>}
        </button>
        <button className="login-row__secondary" type="button" onClick={() => setShowImport((value) => !value)} disabled={isCapturing || isImporting}>{showImport ? 'Close paste form' : 'Paste a saved login'}</button>
        {info.connected && <button className="login-row__secondary" type="button" onClick={() => { void onRevoke(platform); }} disabled={isCapturing || isImporting}><Unlink size={14} /> Disconnect</button>}
      </div>
    </div>
    {showImport && <form className="login-import" onSubmit={submitImport} aria-labelledby={`login-import-${platform}`}>
      <h3 id={`login-import-${platform}`}>Paste a saved {meta.label} login</h3>
      <ol className="login-import__steps"><li>{meta.tokenHint}</li><li>Paste it below and save. The value is hidden while you type.</li></ol>
      <label className="field">Cookie or exported login data
        <input className="input" type="password" autoComplete="off" spellCheck={false} value={importText} onChange={(event) => setImportText(event.target.value)} placeholder={meta.tokenPlaceholder} />
      </label>
      <button className="btn btn-primary btn-s" type="submit" disabled={isImporting || !importText.trim()}>{isImporting ? <RefreshCw size={14} className="spin" /> : <Check size={14} />}Save login</button>
    </form>}
  </li>;
}

export function SessionManager({ onSessionChange }: { onSessionChange?: () => void }) {
  const [status, setStatus] = useState<SessionStatus>(kept ?? emptyStatus);
  const [capturingPlatform, setCapturingPlatform] = useState<Platform | null>(null);
  const [message, setMessage] = useState<{ type: 'success' | 'error' | 'info'; text: string } | null>(null);
  const [loading, setLoading] = useState(kept === null);

  const loadStatus = useCallback(async () => {
    try { const current = await getSessionStatus(); if (current) { kept = current; setStatus(current); } }
    catch { /* Backend may be offline or unreachable on remote hosting. */ }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { void loadStatus(); }, [loadStatus]);

  const handleConnect = async (platform: Platform) => {
    setCapturingPlatform(platform);
    setMessage({ type: 'info', text: `Opening a sign-in window for ${PLATFORM_META[platform].label}. Sign in there and it will close when done.` });
    try { const response = await captureSession(platform); setMessage({ type: 'success', text: response.message }); await loadStatus(); onSessionChange?.(); }
    catch (error) { const detail = errMsg(error, error instanceof Error && error.message ? error.message : 'Unknown error'); setMessage({ type: 'error', text: `Could not connect ${PLATFORM_META[platform].label}: ${detail}` }); }
    finally { setCapturingPlatform(null); }
  };

  const handleRevoke = async (platform: Platform) => {
    try { const response = await revokeSession(platform); setMessage({ type: 'info', text: response.message }); await loadStatus(); onSessionChange?.(); }
    catch { setMessage({ type: 'error', text: 'Could not disconnect this login.' }); }
  };

  const handleImport = async (platform: Platform, rawData: string) => {
    try { const response = await importSession(platform, rawData); setMessage({ type: 'success', text: response.message }); await loadStatus(); onSessionChange?.(); }
    catch (error) { const detail = errMsg(error, error instanceof Error && error.message ? error.message : 'Could not save this login'); setMessage({ type: 'error', text: `Could not save this login: ${detail}` }); throw error; }
  };

  if (!loading && !status.can_connect) {
    return <div className="sessions-page" data-off>
      <FormMark className="sessions-crop" size={760} radii={SPAM_SHAPE} />
      <header className="sessions-heading"><h1 className="page-title">Connected logins</h1><p className="page-lede">Logins are off on this hosted copy.</p></header>
      <aside className="sessions-privacy"><strong>Why</strong><p>Every visitor would share a login saved here. To connect one, <a href="https://github.com/pushpam2404/fake_acc#readme">run the app on your own computer</a>. Links to public pages and typed-in numbers work without it.</p></aside>
    </div>;
  }

  return <div className="sessions-page">
    <FormMark className="sessions-crop" size={760} radii={SPAM_SHAPE} />
    <header className="sessions-heading"><h1 className="page-title">Connected logins</h1><p className="page-lede">A saved login may let scans read profile pages that require sign-in. Sample accounts work without signing in.</p></header>
    <p className="sessions-expiry">When a site expires a login, reconnect here or paste a fresh cookie. Your password is never saved.</p>
    <aside className="sessions-privacy"><strong>Where logins go</strong><p>The login is sent to the server running this app and saved there. You are running the app yourself, so that is your computer.</p></aside>
    {message && <div className={`sessions-message sessions-message--${message.type}`} role={message.type === 'error' ? 'alert' : 'status'}>{message.text}</div>}
    {loading ? <div className="sessions-loading" role="status"><span className="spinner" />Loading connection status...</div> : <ul className="login-list">
      {(['twitter', 'instagram', 'facebook'] as Array<Platform>).map((platform) => <PlatformRow key={platform} platform={platform} info={status[platform]} isCapturing={capturingPlatform === platform} onConnect={handleConnect} onRevoke={handleRevoke} onImport={handleImport} />)}
    </ul>}
  </div>;
}
