import React, { useState, useEffect, useCallback } from 'react';
import type { SessionStatus, PlatformSessionInfo } from './types';
import { getSessionStatus, captureSession, revokeSession, importSession, errMsg } from './api';
import { CheckCircle2, AlertTriangle, XCircle, Link, Unlink, RefreshCw, Shield, KeyRound, Check } from 'lucide-react';

type Platform = 'twitter' | 'instagram' | 'facebook';

const PLATFORM_META: Record<Platform, {
  label: string;
  icon: string;
  color: string;
  loginNote: string;
  reliabilityBefore: string;
  reliabilityAfter: string;
  tokenPlaceholder: string;
  tokenHint: string;
}> = {
  twitter: {
    label: 'X',
    icon: 'X',
    color: '#1f1b16',
    loginNote: 'Localhost: Opens an interactive X window. Cloud: Paste your auth_token cookie or session JSON below.',
    reliabilityBefore: '~20%',
    reliabilityAfter: '~85%',
    tokenPlaceholder: 'Paste auth_token or JSON...',
    tokenHint: 'Copy your "auth_token" cookie from DevTools > Application > Cookies on x.com',
  },
  instagram: {
    label: 'Instagram',
    icon: 'IG',
    color: '#1f1b16',
    loginNote: 'Localhost: Opens an Instagram window. Cloud: Paste your sessionid cookie or session JSON below.',
    reliabilityBefore: '~15%',
    reliabilityAfter: '~80%',
    tokenPlaceholder: 'Paste sessionid or JSON...',
    tokenHint: 'Copy your "sessionid" cookie from DevTools > Application > Cookies on instagram.com',
  },
  facebook: {
    label: 'Facebook',
    icon: 'FB',
    color: '#1f1b16',
    loginNote: 'Most public Facebook profiles work without login. Paste cookies for private profile scans.',
    reliabilityBefore: '~30%',
    reliabilityAfter: '~90%',
    tokenPlaceholder: 'Paste c_user / xs cookies or JSON...',
    tokenHint: 'Paste your c_user / xs cookies or full storageState JSON',
  },
};

function formatDate(iso: string | null): string {
  if (!iso) { return 'Never'; }
  try {
    return new Date(iso).toLocaleDateString('en-IN', {
      day: 'numeric', month: 'short', year: 'numeric',
      hour: '2-digit', minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

interface PlatformCardProps {
  platform: Platform;
  info: PlatformSessionInfo;
  onConnect: (platform: Platform) => Promise<void>;
  onRevoke: (platform: Platform) => Promise<void>;
  onImport: (platform: Platform, data: string) => Promise<void>;
  isCapturing: boolean;
}

function PlatformCard({ platform, info, onConnect, onRevoke, onImport, isCapturing }: PlatformCardProps) {
  const meta = PLATFORM_META[platform];
  const isConnected = info.connected;
  const isBusy = isCapturing;
  const [showImport, setShowImport] = useState(false);
  const [importText, setImportText] = useState('');
  const [isImporting, setIsImporting] = useState(false);

  const handleImportSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!importText.trim()) { return; }
    setIsImporting(true);
    onImport(platform, importText.trim())
      .then(() => {
        setImportText('');
        setShowImport(false);
      })
      .catch(() => undefined)
      .finally(() => { setIsImporting(false); });
  };

  return (
    <div style={{
      background: 'var(--bg-card)',
      border: `1px solid ${isConnected ? 'rgba(31,122,69,0.35)' : 'var(--border-default)'}`,
      borderRadius: '10px',
      padding: '1.2rem 1.4rem',
      display: 'flex',
      flexDirection: 'column',
      gap: '0.75rem',
      transition: 'border-color 0.2s',
    }}>
      {/* Header row */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
          <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.75rem', lineHeight: 1, display: 'inline-grid', placeItems: 'center', width: 28, height: 28, borderRadius: 6, background: 'var(--bg-card)', color: 'var(--text-secondary)', boxShadow: 'inset 0 0 0 1px var(--border-default)' }}>{meta.icon}</span>
          <span style={{ fontWeight: 600, fontSize: '0.95rem', color: 'var(--text-primary)' }}>
            {meta.label}
          </span>
        </div>

        {/* Status badge */}
        <div style={{
          display: 'flex',
          alignItems: 'center',
          gap: '0.35rem',
          padding: '3px 10px',
          borderRadius: '20px',
          fontSize: '0.72rem',
          fontWeight: 600,
          background: isConnected ? 'rgba(31,122,69,0.12)' : 'rgba(31,27,22,0.05)',
          color: isConnected ? '#1f7a45' : 'var(--text-muted)',
          border: `1px solid ${isConnected ? 'rgba(31,122,69,0.3)' : 'var(--border-default)'}`,
        }}>
          {isConnected
            ? <><CheckCircle2 size={12} /> Connected</>
            : <><XCircle size={12} /> Not connected</>
          }
        </div>
      </div>

      {/* Session meta */}
      {isConnected && (
        <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', display: 'flex', gap: '1.5rem', flexWrap: 'wrap' }}>
          <span>Connected {formatDate(info.captured_at)}</span>
          <span className="tnum">{info.cookies_count} cookies</span>
        </div>
      )}

      {/* Reliability row */}
      <div style={{
        background: 'var(--bg-input)',
        borderRadius: '6px',
        padding: '0.5rem 0.75rem',
        fontSize: '0.76rem',
        color: 'var(--text-secondary)',
        display: 'flex',
        gap: '1.5rem',
      }}>
        <span>Before: <b style={{ color: 'var(--color-fake)' }}>{meta.reliabilityBefore}</b></span>
        <span>After connecting: <b style={{ color: 'var(--color-real)' }}>{meta.reliabilityAfter}</b></span>
      </div>

      {/* Login hint */}
      {!isConnected && (
        <p style={{ fontSize: '0.76rem', color: 'var(--text-muted)', margin: 0, lineHeight: 1.5 }}>
          {meta.loginNote}
        </p>
      )}

      {/* Action buttons */}
      <div style={{ display: 'flex', gap: '0.6rem', marginTop: '0.2rem', flexWrap: 'wrap' }}>
        <button
          type="button"
          onClick={() => { void onConnect(platform); }}
          disabled={isBusy || isImporting}
          title="Opens a local Chromium window (for local execution)"
          style={{
            flex: 1,
            minWidth: '130px',
            padding: '0.5rem 0.8rem',
            borderRadius: '6px',
            border: 'none',
            background: isConnected
              ? 'var(--bg-card)'
              : '#1f1b16',
            color: isConnected ? 'var(--text-primary)' : 'white',
            fontWeight: 600,
            fontSize: '0.8rem',
            cursor: isBusy ? 'not-allowed' : 'pointer',
            opacity: isBusy ? 0.6 : 1,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '0.4rem',
          }}
        >
          {isBusy
            ? <><RefreshCw size={13} className="spin" /> Opening browser...</>
            : isConnected
              ? <><RefreshCw size={13} /> Reconnect (Local)</>
              : <><Link size={13} /> Connect {meta.label}</>
          }
        </button>

        <button
          type="button"
          onClick={() => setShowImport(!showImport)}
          disabled={isBusy || isImporting}
          style={{
            padding: '0.5rem 0.8rem',
            borderRadius: '6px',
            border: '1px solid var(--border-default)',
            background: showImport ? 'rgba(94,85,74,0.15)' : 'var(--bg-input)',
            color: showImport ? '#5e554a' : 'var(--text-secondary)',
            fontWeight: 600,
            fontSize: '0.8rem',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: '0.4rem',
          }}
        >
          <KeyRound size={13} />
          {showImport ? 'Close' : 'Paste token or cookies'}
        </button>

        {isConnected && (
          <button
            type="button"
            onClick={() => { void onRevoke(platform); }}
            disabled={isBusy || isImporting}
            style={{
              padding: '0.5rem 0.8rem',
              borderRadius: '6px',
              border: '1px solid rgba(180,35,42,0.3)',
              background: 'rgba(180,35,42,0.08)',
              color: 'var(--color-fake)',
              fontWeight: 600,
              fontSize: '0.8rem',
              cursor: isBusy ? 'not-allowed' : 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '0.4rem',
            }}
          >
            <Unlink size={13} /> Disconnect
          </button>
        )}
      </div>

      {/* Inline Token / Cookie Import Form */}
      {showImport && (
        <form onSubmit={handleImportSubmit} style={{
          marginTop: '0.4rem',
          padding: '0.8rem',
          background: 'var(--bg-input)',
          borderRadius: '6px',
          border: '1px dashed rgba(94,85,74,0.4)',
          display: 'flex',
          flexDirection: 'column',
          gap: '0.5rem',
        }}>
          <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
            💡 {meta.tokenHint}
          </div>
          <div style={{ display: 'flex', gap: '0.5rem' }}>
            <input
              type="text"
              value={importText}
              onChange={(e) => setImportText(e.target.value)}
              placeholder={meta.tokenPlaceholder}
              style={{
                flex: 1,
                padding: '0.45rem 0.7rem',
                borderRadius: '4px',
                border: '1px solid var(--border-default)',
                background: 'var(--bg-card)',
                color: 'var(--text-primary)',
                fontSize: '0.78rem',
                outline: 'none',
              }}
            />
            <button
              type="submit"
              disabled={isImporting || !importText.trim()}
              style={{
                padding: '0.45rem 0.9rem',
                borderRadius: '4px',
                border: 'none',
                background: '#1f1b16',
                color: 'white',
                fontWeight: 600,
                fontSize: '0.78rem',
                cursor: !importText.trim() ? 'not-allowed' : 'pointer',
                opacity: !importText.trim() ? 0.6 : 1,
                display: 'flex',
                alignItems: 'center',
                gap: '0.3rem',
              }}
            >
              {isImporting ? <RefreshCw size={12} className="spin" /> : <Check size={12} />}
              Save
            </button>
          </div>
        </form>
      )}
    </div>
  );
}

interface SessionManagerProps {
  onSessionChange?: () => void;
}

const emptyStatus: SessionStatus = {
  twitter: { connected: false, captured_at: null, cookies_count: 0 },
  instagram: { connected: false, captured_at: null, cookies_count: 0 },
  facebook: { connected: false, captured_at: null, cookies_count: 0 },
};

export function SessionManager({ onSessionChange }: SessionManagerProps) {
  const [status, setStatus] = useState<SessionStatus>(emptyStatus);
  const [capturingPlatform, setCapturingPlatform] = useState<Platform | null>(null);
  const [message, setMessage] = useState<{ type: 'success' | 'error' | 'info'; text: string } | null>(null);
  const [loading, setLoading] = useState(false);


  const loadStatus = useCallback(async () => {
    try {
      const s = await getSessionStatus();
      if (s) { setStatus(s); }
    } catch {
      // Backend may be offline or unreachable on remote hosting
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  const handleConnect = async (platform: Platform) => {
    setCapturingPlatform(platform);
    setMessage({ type: 'info', text: `Opening Chromium window for ${PLATFORM_META[platform].label}. Sign in as usual, the window closes by itself.` });
    try {
      const res = await captureSession(platform);
      setMessage({ type: 'success', text: res.message });
      await loadStatus();
      onSessionChange?.();
    } catch (error) {
      const detail = errMsg(error, error instanceof Error && error.message ? error.message : 'Unknown error');
      setMessage({ type: 'error', text: `Failed to capture session: ${detail}` });
    } finally {
      setCapturingPlatform(null);
    }
  };

  const handleRevoke = async (platform: Platform) => {
    try {
      const res = await revokeSession(platform);
      setMessage({ type: 'info', text: res.message });
      await loadStatus();
      onSessionChange?.();
    } catch {
      setMessage({ type: 'error', text: 'Failed to disconnect session.' });
    }
  };

  const handleImport = async (platform: Platform, rawData: string) => {
    try {
      const res = await importSession(platform, rawData);
      setMessage({ type: 'success', text: res.message });
      await loadStatus();
      onSessionChange?.();
    } catch (error) {
      const detail = errMsg(error, error instanceof Error && error.message ? error.message : 'Failed to import session');
      setMessage({ type: 'error', text: `Import failed: ${detail}` });
      throw error;
    }
  };

  const displayStatus = status;

  return (
    <div style={{ maxWidth: '680px', margin: '0 auto' }}>

      {/* Header */}
      <div style={{ marginBottom: '1.5rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', marginBottom: '0.5rem' }}>
          <Shield size={20} color="#5e554a" />
          <h2 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 600, color: 'var(--text-primary)' }}>
            Platform sessions
          </h2>
        </div>
        <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--text-muted)', lineHeight: 1.6 }}>
          Connecting an account lets the URL scan read profiles that need a login.
          Sessions are stored locally as browser cookies — <b>your password is never saved</b>.
          Reconnect every ~30 days when sessions expire.
        </p>
      </div>

      {/* Toast message */}
      {message && (
        <div style={{
          marginBottom: '1rem',
          padding: '0.75rem 1rem',
          borderRadius: '8px',
          fontSize: '0.82rem',
          display: 'flex',
          alignItems: 'flex-start',
          gap: '0.5rem',
          background: message.type === 'success'
            ? 'rgba(31,122,69,0.1)'
            : message.type === 'error'
              ? 'rgba(180,35,42,0.1)'
              : 'rgba(94,85,74,0.1)',
          border: `1px solid ${message.type === 'success'
            ? 'rgba(31,122,69,0.3)'
            : message.type === 'error'
              ? 'rgba(180,35,42,0.3)'
              : 'rgba(94,85,74,0.3)'}`,
          color: message.type === 'success'
            ? '#5fbf8a'
            : message.type === 'error'
              ? '#e5686d'
              : '#a5b4fc',
        }}>
          {message.type === 'success' && <CheckCircle2 size={15} style={{ flexShrink: 0, marginTop: '1px' }} />}
          {message.type === 'error' && <XCircle size={15} style={{ flexShrink: 0, marginTop: '1px' }} />}
          {message.type === 'info' && <AlertTriangle size={15} style={{ flexShrink: 0, marginTop: '1px' }} />}
          <span>{message.text}</span>
        </div>
      )}

      {/* Platform cards */}
      {loading ? (
        <div style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
          Loading session status...
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          {(['twitter', 'instagram', 'facebook'] as Array<Platform>).map((platform) => (
            <PlatformCard
              key={platform}
              platform={platform}
              info={displayStatus[platform]}
              onConnect={handleConnect}
              onRevoke={handleRevoke}
              onImport={handleImport}
              isCapturing={capturingPlatform === platform}
            />
          ))}
        </div>
      )}

      {/* Privacy note */}
      <div style={{
        marginTop: '1.5rem',
        padding: '0.75rem 1rem',
        borderRadius: '8px',
        background: 'var(--bg-input)',
        border: '1px solid var(--border-default)',
        fontSize: '0.75rem',
        color: 'var(--text-muted)',
        lineHeight: 1.6,
      }}>
        🔐 <b>Privacy</b>: Sessions are stored in <code>backend/sessions/</code> as JSON files
        on your local machine only. They are never uploaded to any server.
        You can revoke any session at any time using the Disconnect button above.
      </div>
    </div>
  );
}
