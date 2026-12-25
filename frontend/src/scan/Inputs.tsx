import { useState } from 'react';
import { PRESET_ACCOUNTS } from '../presets';
import { axisRadii } from '../shape/geometry';
import { FormMark } from '../shape/Form';
import type { Scan } from './useScan';

type NumberField = 'followers' | 'following' | 'post_count' | 'account_age_days' | 'bio_length';

function NumberInput({ scan, field, label, required = false }: { scan: Scan; field: NumberField; label: string; required?: boolean }) {
  const value = scan.form[field];
  return (
    <label className="field">
      {label}
      <input
        className="input"
        type="number"
        min="0"
        required={required}
        // A negative age is the backend's "not read".
        value={typeof value === 'number' && value >= 0 ? value : ''}
        onChange={(e) => {
          const typed = Math.trunc(e.target.valueAsNumber);
          scan.edit(field, Number.isNaN(typed) && !required ? undefined : typed);
        }}
      />
    </label>
  );
}

export function Inputs({ scan }: { scan: Scan }) {
  const [url, setUrl] = useState('');
  const { platform, form } = scan;

  return (
    <div className="scan-inputs">
      <div className="segmented" role="group" aria-label="Platform">
        <button type="button" aria-pressed={platform === 'twitter'} onClick={() => scan.load('twitter')}>X</button>
        <button type="button" aria-pressed={platform === 'meta'} onClick={() => scan.load('meta')}>Instagram and Facebook</button>
      </div>

      <fieldset className="samples">
        <legend>Demo accounts, made up</legend>
        {PRESET_ACCOUNTS.filter((p) => p.platform === platform).map((p) => (
          <button type="button" key={p.id} className="sample" aria-pressed={scan.presetId === p.id} onClick={() => scan.load(platform, p.id)}>
            <FormMark radii={axisRadii(p.features, platform)} size={44} />
            <span><strong>{p.name}</strong><small>{p.description}</small></span>
          </button>
        ))}
      </fieldset>

      <form className="metrics" onSubmit={(e) => { e.preventDefault(); void scan.score(); }}>
        {scan.scored?.link === 'unread' && (
          <p className="alert metrics-note">We couldn’t read this profile. Type its real followers, following and posts here, then score.</p>
        )}
        <NumberInput scan={scan} field="followers" label="Followers" required />
        <NumberInput scan={scan} field="following" label="Following" required />
        <NumberInput scan={scan} field="post_count" label="Posts" required />
        {platform === 'twitter' ? (
          <>
            <NumberInput scan={scan} field="account_age_days" label="Account age, days" />
            <label className="field">
              Verified
              <select className="input" value={form.verified || 0} onChange={(e) => scan.edit('verified', Number(e.target.value))}>
                <option value={0}>No</option>
                <option value={1}>Yes, verified badge</option>
              </select>
            </label>
            <label className="field">
              Username
              <input className="input mono" type="text" value={form.username || ''} onChange={(e) => scan.edit('username', e.target.value)} />
            </label>
          </>
        ) : (
          <>
            <label className="field">
              Profile picture
              <select className="input" value={form.has_profile_pic || 0} onChange={(e) => scan.edit('has_profile_pic', Number(e.target.value))}>
                <option value={0}>Default avatar</option>
                <option value={1}>Own photo</option>
              </select>
            </label>
            <NumberInput scan={scan} field="bio_length" label="Bio length, characters" />
          </>
        )}
        <button type="submit" className="btn btn-primary metrics-go" disabled={scan.busy !== null}>
          {scan.busy === 'score' ? <><span className="spinner" /> Scoring</> : 'Score account'}
        </button>
      </form>

      <form className="url-scan" onSubmit={(e) => { e.preventDefault(); if (url.trim()) { void scan.scanUrl(url); } }}>
        <label className="field">
          Or try a public Instagram, X or Facebook link
          <input className="input" type="text" placeholder="https://x.com/handle" value={url} onChange={(e) => setUrl(e.target.value)} />
        </label>
        <button type="submit" className="btn" disabled={scan.busy !== null || !url.trim()}>
          {scan.busy === 'url' ? <><span className="spinner" /> Scanning</> : 'Scan link'}
        </button>
        <p>Reading a page often fails, especially on X. Numbers you type are always used as they are.</p>
      </form>
    </div>
  );
}
