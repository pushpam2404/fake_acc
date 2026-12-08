import React, { useState, useEffect } from 'react';
import { PRESET_ACCOUNTS } from './presets';
import { analyzeAccount, checkHealth, analyzeUrl, downloadReport, createCase, errMsg } from './api';
import type { AccountFeatures, AnalyzeResponse, CaseCreate } from './types';
import { SessionManager } from './SessionManager';
import { EscalationView } from './EscalationView';
import { BatchView } from './BatchView';
import { CheckCircle2, AlertTriangle, XCircle, Search, RotateCcw, FileDown, Shield, LayoutDashboard, KeyRound, Scale, BarChart3 } from 'lucide-react';
import { NetworkGraph } from './NetworkGraph';
import { MediaAuditView } from './MediaAuditView';
import './index.css';

export default function App() {
  const [activeTab, setActiveTab] = useState<'scan' | 'batch' | 'escalation' | 'sessions'>('scan');
  const [platform, setPlatform] = useState<'twitter' | 'meta'>('twitter');
  const [selectedPresetId, setSelectedPresetId] = useState<string>('tw_bot');
  const [formData, setFormData] = useState<AccountFeatures>(PRESET_ACCOUNTS[0].features);
  const [result, setResult] = useState<AnalyzeResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [profileUrl, setProfileUrl] = useState<string>('');
  const [scraping, setScraping] = useState<boolean>(false);
  const [escalateLoading, setEscalateLoading] = useState<boolean>(false);
  const [escalateToast, setEscalateToast] = useState<{ msg: string; type: 'success' | 'error' } | null>(null);

  // Wake the backend on mount (free hosting sleeps when idle); the result is not shown
  useEffect(() => {
    checkHealth().catch(() => undefined);
  }, []);

  const currentPresets = PRESET_ACCOUNTS.filter((p) => p.platform === platform);

  const handlePlatformSwitch = (newPlatform: 'twitter' | 'meta') => {
    setPlatform(newPlatform);
    const firstPreset = PRESET_ACCOUNTS.find((p) => p.platform === newPlatform);
    if (firstPreset) {
      setSelectedPresetId(firstPreset.id);
      setFormData({ ...firstPreset.features });
    }
    setResult(null);
    setError(null);
  };

  const handleSelectPreset = (presetId: string) => {
    setSelectedPresetId(presetId);
    const preset = PRESET_ACCOUNTS.find((p) => p.id === presetId);
    if (preset) {
      setFormData({ ...preset.features });
    }
    setResult(null);
    setError(null);
  };

  const handleInputChange = (field: keyof AccountFeatures, value: AccountFeatures[keyof AccountFeatures]) => {
    setFormData((prev: AccountFeatures) => ({
      ...prev,
      [field]: typeof value === 'number' && Number.isNaN(value) ? 0 : value,
    }));
  };

  const handleAnalyze = async () => {
    if (loading) { return; } // Prevent double click mid-request
    setLoading(true);
    setError(null);
    setResult(null);

    try {
      const payload: AccountFeatures = {
        ...formData,
        platform,
      };
      const res = await analyzeAccount(payload);
      setResult(res);
    } catch (error_) {
      setError(errMsg(error_, 'Failed to connect to backend API server at http://localhost:8000/analyze'));
    } finally {
      setLoading(false);
    }
  };

  const handleReset = () => {
    setResult(null);
    setError(null);
    setProfileUrl('');
  };

  const handleAnalyzeUrl = async () => {
    if (!profileUrl.trim()) { return; }
    setScraping(true);
    setError(null);
    setResult(null);

    try {
      const res = await analyzeUrl(profileUrl);
      setResult(res);
      if (res.raw_features) {
        setFormData(res.raw_features);
        if (res.platform === 'twitter' || res.platform === 'meta') {
          setPlatform(res.platform);
        }
      }
    } catch (error_) {
      setError(errMsg(error_, 'Failed to scan profile URL. The server may be offline or rate-limited.'));
    } finally {
      setScraping(false);
    }
  };

  const handleDownloadReport = async () => {
    if (!result) { return; }
    try {
      const username = result.username || formData.username || 'target_profile';
      const blob = await downloadReport(username, formData, result);
      const blobUrl = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = `ITBP_Forensic_Report_${username}.pdf`;
      document.body.append(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(blobUrl);
    } catch {
      setError('Failed to export forensic report PDF.');
    }
  };

  const handleEscalate = async () => {
    if (!result || escalateLoading) { return; }
    if (result.classification !== 'FAKE' && result.classification !== 'SUSPICIOUS') { return; }
    setEscalateLoading(true);
    try {
      const platform: 'twitter' | 'meta' =
        result.platform === 'twitter' ? 'twitter' : 'meta';
      const payload: CaseCreate = {
        platform,
        handle: result.username || formData.username || 'unknown_handle',
        risk_score: result.risk_score,
        classification: result.classification,
        reasons: result.reasons ?? [],
      };
      await createCase(payload);
      setEscalateToast({ msg: `@${payload.handle} opened as a case`, type: 'success' });
      setTimeout(() => setEscalateToast(null), 4000);
    } catch (error_) {
      setEscalateToast({ msg: errMsg(error_, 'Escalation failed'), type: 'error' });
      setTimeout(() => setEscalateToast(null), 4000);
    } finally {
      setEscalateLoading(false);
    }
  };


  return (
    <div className="container">
      {/* PUBLICATION EDITORIAL HEADER */}
      <header className="app-header">
        <div>
          <div className="eyebrow">Case file · X, Instagram, Facebook</div>
          <h1 className="publication-title">Fake account detector</h1>
          <div className="publication-issue">Score a social media profile for bot or fake behaviour, see which signals drove the score, and open a case when it needs review</div>
        </div>
      </header>

      {/* TOP NAVIGATION TABS */}
      <nav className="nav-tabs" aria-label="Sections">
        {([
          { key: 'scan',       label: 'Scan a profile', icon: <LayoutDashboard size={16} strokeWidth={1.5} /> },
          { key: 'batch',      label: 'Batch CSV',      icon: <BarChart3 size={16} strokeWidth={1.5} /> },
          { key: 'escalation', label: 'Cases',          icon: <Scale size={16} strokeWidth={1.5} /> },
          { key: 'sessions',   label: 'Sessions',       icon: <KeyRound size={16} strokeWidth={1.5} /> },
        ] as const).map(({ key, label, icon }) => (
          <button
            type="button"
            key={key}
            className="nav-tab"
            aria-current={activeTab === key ? 'page' : undefined}
            onClick={() => setActiveTab(key)}
          >
            {icon} {label}
          </button>
        ))}
      </nav>

      {activeTab === 'scan' && (
        <div className="dashboard-grid">
        {/* LEFT COLUMN: EDITORIAL FORM & PRESETS */}
        <div className="editorial-panel" style={{ padding: '1.75rem' }}>
          {/* SECTION 00: PROFILE URL SCAN */}
          <div className="section-header">
            <h2 className="section-title">
              <span className="section-num">01</span> Profile link
            </h2>
          </div>

          <div style={{ marginBottom: '1.75rem' }}>
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <input
                type="text"
                placeholder="https://x.com/handle"
                className="form-input"
                style={{ flex: 1, margin: 0 }}
                value={profileUrl}
                onChange={(e: React.ChangeEvent<HTMLInputElement>) => setProfileUrl(e.target.value)}
              />
              <button
                type="button"
                className="analyze-btn"
                style={{ width: 'auto', marginTop: 0, padding: '0 1.25rem', whiteSpace: 'nowrap' }}
                onClick={() => { void handleAnalyzeUrl(); }}
                disabled={scraping || !profileUrl}
              >
                {scraping ? (
                  <>
                    <div className="spinner" /> Scanning
                  </>
                ) : (
                  'Scan profile'
                )}
              </button>
            </div>
            <div style={{ display: 'flex', gap: '0.5rem', marginTop: '6px', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
              <span>Public Instagram, X and Facebook profiles</span>
            </div>
          </div>

          {/* SECTION 01: PLATFORM SELECTION */}
          <div className="section-header">
            <h2 className="section-title">
              <span className="section-num">02</span> Platform
            </h2>
          </div>

          <div className="platform-tabs" style={{ marginBottom: '1.75rem' }}>
            <button
              type="button"
              className={`tab-btn ${platform === 'twitter' ? 'active' : ''}`}
              onClick={() => handlePlatformSwitch('twitter')}
            >
              X
            </button>
            <button
              type="button"
              className={`tab-btn ${platform === 'meta' ? 'active' : ''}`}
              onClick={() => handlePlatformSwitch('meta')}
            >
              Meta (Instagram & Facebook)
            </button>
          </div>

          {/* SECTION 02: PRESETS */}
          <div className="section-header">
            <h3 className="section-title">
              <span className="section-num">03</span> Sample accounts
            </h3>
          </div>

          <div className="presets-grid">
            {currentPresets.map((preset) => (
              <div
                key={preset.id}
                className={`preset-card ${selectedPresetId === preset.id ? 'active' : ''}`}
                onClick={() => handleSelectPreset(preset.id)}
                title={preset.description}
              >
                <div className="preset-name">{preset.name}</div>
                <div className="preset-desc">{preset.description}</div>
              </div>
            ))}
          </div>

          {/* SECTION 03: FORM METRICS */}
          <div className="section-header">
            <h3 className="section-title">
              <span className="section-num">04</span> Account metrics
            </h3>
          </div>

          <div className="form-grid">
            <div className="form-group">
              <label className="form-label">Followers</label>
              <input
                type="number"
                className="form-input"
                value={formData.followers}
                onChange={(e: React.ChangeEvent<HTMLInputElement>) => handleInputChange('followers', Number.parseInt(e.target.value) || 0)}
              />
            </div>

            <div className="form-group">
              <label className="form-label">Following</label>
              <input
                type="number"
                className="form-input"
                value={formData.following}
                onChange={(e: React.ChangeEvent<HTMLInputElement>) => handleInputChange('following', Number.parseInt(e.target.value) || 0)}
              />
            </div>

            <div className="form-group">
              <label className="form-label">Posts</label>
              <input
                type="number"
                className="form-input"
                value={formData.post_count}
                onChange={(e: React.ChangeEvent<HTMLInputElement>) => handleInputChange('post_count', Number.parseInt(e.target.value) || 0)}
              />
            </div>

            {platform === 'twitter' ? (
              <>
                <div className="form-group">
                  <label className="form-label">Account age, days</label>
                  <input
                    type="number"
                    className="form-input"
                    value={formData.account_age_days || 0}
                    onChange={(e: React.ChangeEvent<HTMLInputElement>) => handleInputChange('account_age_days', Number.parseInt(e.target.value) || 0)}
                  />
                </div>

                <div className="form-group">
                  <label className="form-label">Verified</label>
                  <select
                    className="form-input custom-select"
                    value={formData.verified || 0}
                    onChange={(e: React.ChangeEvent<HTMLSelectElement>) => handleInputChange('verified', Number.parseInt(e.target.value))}
                  >
                    <option value={0}>No</option>
                    <option value={1}>Yes, verified badge</option>
                  </select>
                </div>

                <div className="form-group">
                  <label className="form-label">Handle</label>
                  <input
                    type="text"
                    className="form-input"
                    value={formData.username || ''}
                    onChange={(e: React.ChangeEvent<HTMLInputElement>) => handleInputChange('username', e.target.value)}
                  />
                </div>
              </>
            ) : (
              <>
                <div className="form-group">
                  <label className="form-label">Profile picture</label>
                  <select
                    className="form-input custom-select"
                    value={formData.has_profile_pic || 0}
                    onChange={(e: React.ChangeEvent<HTMLSelectElement>) => handleInputChange('has_profile_pic', Number.parseInt(e.target.value))}
                  >
                    <option value={0}>Default avatar</option>
                    <option value={1}>Own photo</option>
                  </select>
                </div>

                <div className="form-group">
                  <label className="form-label">Bio length, characters</label>
                  <input
                    type="number"
                    className="form-input"
                    value={formData.bio_length || 0}
                    onChange={(e: React.ChangeEvent<HTMLInputElement>) => handleInputChange('bio_length', Number.parseInt(e.target.value) || 0)}
                  />
                </div>
              </>
            )}
          </div>

          <div style={{ display: "flex", flexWrap: "wrap", gap: "0.75rem", marginTop: "1.5rem" }}>
            <button type="button" className="analyze-btn" onClick={() => { void handleAnalyze(); }} disabled={loading} style={{ flex: "1 1 14rem", marginTop: 0 }}>
              {loading ? (
                <>
                  <div className="spinner" /> Scoring
                </>
              ) : (
                <>
                  <Search size={16} strokeWidth={1.5} /> Score account
                </>
              )}
            </button>

            <button
              type="button"
              className="analyze-btn btn-secondary"
              onClick={handleReset}
              style={{ width: "auto", marginTop: 0 }}
              title="Clear the result"
            >
              <RotateCcw size={16} strokeWidth={1.5} /> Reset
            </button>
          </div>
        </div>

        {/* RIGHT COLUMN: EDITORIAL REPORT PANEL */}
        <div className="editorial-panel result-card">
          {error && (
            <div className="alert-error">
              <AlertTriangle size={18} />
              <span>{error}</span>
            </div>
          )}

          {result ? (
            <div>
              {/* CLASSIFICATION BADGE */}
              <div className="classification-header">
                <div>
                  <div className="eyebrow">{result.platform === 'twitter' ? 'X' : result.platform === 'meta' ? 'Instagram and Facebook' : result.platform} model</div>
                  <h2 style={{ fontSize: '1.25rem', marginTop: '2px' }}>Finding</h2>
                </div>

                <div className={`risk-badge ${result.classification}`}>
                  {result.classification === 'FAKE' && <XCircle size={16} strokeWidth={1.5} style={{ marginRight: '6px' }} />}
                  {result.classification === 'SUSPICIOUS' && <AlertTriangle size={16} strokeWidth={1.5} style={{ marginRight: '6px' }} />}
                  {result.classification === 'REAL' && <CheckCircle2 size={16} strokeWidth={1.5} style={{ marginRight: '6px' }} />}
                  {result.classification === 'FAKE' ? 'Likely fake' : result.classification === 'SUSPICIOUS' ? 'Suspicious' : 'Likely real'}
                </div>
              </div>

              {/* IDENTITY INFO */}
              {result.username && (
                <div style={{
                  background: 'var(--bg-input)',
                  border: '1px solid var(--border-default)',
                  borderRadius: '6px',
                  padding: '0.75rem 1rem',
                  marginTop: '0.75rem',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.35rem',
                  fontSize: '0.85rem',
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <span style={{ color: 'var(--text-muted)', minWidth: '110px' }}>Handle</span>
                    <span className="mono" style={{ color: 'var(--text-primary)', fontWeight: 600 }}>@{result.username}</span>
                  </div>
                  {result.display_name && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                      <span style={{ color: 'var(--text-muted)', minWidth: '110px' }}>Display name</span>
                      <span style={{ color: 'var(--text-primary)', fontWeight: 600 }}>{result.display_name}</span>
                    </div>
                  )}
                </div>
              )}

              {/* RISK SCORE METER */}
              <div className="meter-container">
                <div className="meter-header" style={{ alignItems: 'flex-end', marginBottom: '12px' }}>
                  <div>
                    <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginBottom: '6px' }}>Risk score</div>
                    <div className="score">
                      <span className="score-value">{result.risk_score.toFixed(1)}</span>
                      <span className="score-scale">/ 100</span>
                    </div>
                  </div>
                  <span className="mono tnum" style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                    model confidence {Math.round(result.confidence * 100)}%
                  </span>
                </div>
                <div className="meter-bar-bg">
                  <div
                    className={`meter-bar-fill ${result.classification}`}
                    style={{ width: `${Math.min(100, Math.max(0, result.risk_score))}%` }}
                  />
                </div>
                <div className="meter-scale">
                  <span>0 authentic</span>
                  <span>100 fake or bot</span>
                </div>
              </div>

              {/* SHAP EXPLANATION REASONS */}
              <div>
                <h3 className="reasons-title">
                  Why this score <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 400 }}>SHAP, strongest first</span>
                </h3>
                <ul className="reasons-list">
                  {result.reasons.map((reason: string, idx: number) => (
                    <li key={idx} className="reason-item">
                      <div className="reason-bullet">{String(idx + 1).padStart(2, '0')}</div>
                      <span>{reason}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* MULTIMODAL MEDIA & PHISHING AUDIT */}
              <MediaAuditView
                contentAnalysis={result.content_analysis}
                posts={result.posts}
                avatarUrl={result.avatar_url}
                bio={result.bio}
                externalUrl={result.external_url}
                username={result.username}
              />

              {/* CO-OCCURRENCE NETWORK GRAPH */}
              {result.network_graph && (
                <NetworkGraph data={result.network_graph} />
              )}

              {/* PDF EXPORT BUTTON */}
              <div style={{ display: 'flex', gap: '0.75rem', marginTop: '1.75rem', flexDirection: 'column' }}>

                {/* Escalate to Central Agency (only for FAKE / SUSPICIOUS) */}
                {(result.classification === 'FAKE' || result.classification === 'SUSPICIOUS') && (
                  <button
                    type="button"
                    className="analyze-btn"
                    onClick={() => { void handleEscalate(); }}
                    disabled={escalateLoading}
                    style={{ width: '100%', marginTop: 0 }}
                  >
                    {escalateLoading
                      ? <><div className="spinner" /> Opening case</>
                      : <><Scale size={16} strokeWidth={1.5} /> Open a case for review</>}
                  </button>
                )}

                <button
                  type="button"
                  className="analyze-btn btn-secondary"
                  onClick={() => { void handleDownloadReport(); }}
                  style={{ width: '100%', marginTop: 0 }}
                >
                  <FileDown size={16} strokeWidth={1.5} /> Export case file (PDF)
                </button>
              </div>
            </div>
          ) : (
            <div className="empty-state">
              <div className="empty-icon" style={{ marginBottom: '0.6rem' }}>
                <Shield size={28} strokeWidth={1.25} color="var(--text-muted)" />
              </div>
              <h3 style={{ color: 'var(--text-primary)', marginBottom: '8px', fontSize: '1.1rem' }}>
                No account scored yet
              </h3>
              <p style={{ maxWidth: '340px', fontSize: '0.9rem', color: 'var(--text-secondary)', lineHeight: 1.55 }}>
                Scan a public profile link, or pick a sample account and press Score account. The score, its reasons and the case file appear here.
              </p>
            </div>
          )}
        </div>
      </div>
    )}

      {activeTab === 'batch' && (
        <div className="editorial-panel" style={{ padding: '1.75rem' }}>
          <BatchView onNavigateEscalation={() => setActiveTab('escalation')} />
        </div>
      )}

      {activeTab === 'escalation' && (
        <div className="editorial-panel" style={{ padding: '1.75rem' }}>
          <EscalationView />
        </div>
      )}

      {activeTab === 'sessions' && (
        <div className="editorial-panel" style={{ padding: '2rem' }}>
          <SessionManager />
        </div>
      )}

      {/* Inline escalation toast */}
      {escalateToast && (
        <div style={{
          position: 'fixed', bottom: '1.5rem', right: '1.5rem', zIndex: 9999,
          padding: '0.75rem 1.1rem',
          background: '#1f1b16',
          color: '#fdfbf7', borderRadius: '10px',
          fontSize: '0.88rem', fontWeight: 500,
          boxShadow: '0 8px 24px rgba(31,27,22,0.18)',
          display: 'flex', alignItems: 'center', gap: '0.5rem',
          minWidth: '280px',
          animation: 'fadeInUp 0.24s cubic-bezier(0.22, 1, 0.36, 1)',
        }}>
          {escalateToast.type === 'success'
            ? <CheckCircle2 size={15} />
            : <AlertTriangle size={15} />}
          {escalateToast.msg}
          <button
            type="button"
            onClick={() => setEscalateToast(null)}
            style={{ marginLeft: 'auto', background: 'none', color: 'rgba(255,255,255,0.7)', fontSize: '1rem' }}>×</button>
        </div>
      )}
      <style>{`
        @keyframes fadeInUp {
          from { transform: translateY(8px); opacity: 0; }
          to   { transform: translateY(0);   opacity: 1; }
        }
      `}</style>
    </div>
  );
}
