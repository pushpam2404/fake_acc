import { PRESET_ACCOUNTS } from '../presets';
import { axisRadii } from '../shape/geometry';
import { FormMark } from '../shape/Form';
import type { Scan } from './useScan';

type NumberField = 'followers' | 'following' | 'post_count' | 'account_age_days' | 'bio_length' | 'description_length';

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
        value={Number.isFinite(value) ? value : ''}
        onChange={(e) => {
          const typed = Math.trunc(e.target.valueAsNumber);
          scan.edit(field, Number.isNaN(typed) && !required ? undefined : typed);
        }}
      />
    </label>
  );
}

/** Another account by its link. In the form, and beside a result. */
export function LinkForm({ scan, brief = false }: { scan: Scan; brief?: boolean }) {
  const { link, busy } = scan;
  return (
    <form className="url-scan" data-brief={brief || undefined} onSubmit={(e) => { e.preventDefault(); if (link.trim()) { void scan.scanUrl(link); } }}>
      <label className="field">
        {brief ? 'Scan another link' : 'Or try a public Instagram, X or Facebook link'}
        <input className="input" type="text" placeholder="https://x.com/handle" value={link} onChange={(e) => scan.setLink(e.target.value)} />
      </label>
      <button type="submit" className="btn" disabled={busy !== null || !link.trim()}>
        {busy === 'url' ? <><span className="spinner" /> Scanning</> : 'Scan link'}
      </button>
      {!brief && <p>Public Instagram and Facebook pages usually work. X needs a connected login, which only works when you run the app yourself. You can also type the numbers yourself, and leave out what you don’t know.</p>}
    </form>
  );
}

export function Inputs({ scan }: { scan: Scan }) {
  const { platform, form } = scan;

  return (
    <div className="scan-inputs">
      <div className="segmented" role="group" aria-label="Platform">
        <button type="button" aria-pressed={platform === 'twitter'} onClick={() => scan.load('twitter')}>X</button>
        <button type="button" aria-pressed={platform === 'meta'} onClick={() => scan.load('meta')}>Instagram and Facebook</button>
      </div>

      <fieldset className="samples">
        <legend>Demo accounts, made up</legend>
        <div className="sample-row">
          {PRESET_ACCOUNTS.filter((p) => p.platform === platform).map((p) => (
            <button type="button" key={p.id} className="sample" title={p.description} aria-pressed={scan.presetId === p.id} onClick={() => scan.load(platform, p.id)}>
              <FormMark radii={axisRadii(p.features, platform)} size={40} />
              {p.name}
            </button>
          ))}
        </div>
      </fieldset>

      <form className="metrics" onSubmit={(e) => { e.preventDefault(); void scan.score(); }}>
        <NumberInput scan={scan} field="followers" label="Followers" required />
        <NumberInput scan={scan} field="following" label="Following" required />
        <NumberInput scan={scan} field="post_count" label="Posts" />
        {platform === 'twitter' ? (
          <>
            <NumberInput scan={scan} field="account_age_days" label="Account age, days" />
            <label className="field">
              Verified
              <select className="input" value={form.verified ?? ''} onChange={(e) => scan.edit('verified', e.target.value === '' ? undefined : Number(e.target.value))}>
                <option value="">Not known</option>
                <option value={0}>No</option>
                <option value={1}>Yes, verified badge</option>
              </select>
            </label>
            <label className="field">
              Username
              <input className="input mono" type="text" value={form.username || ''} onChange={(e) => scan.edit('username', e.target.value)} />
            </label>
            <NumberInput scan={scan} field="description_length" label="Bio length, characters" />
          </>
        ) : (
          <>
            <label className="field">
              Profile picture
              <select className="input" value={form.has_profile_pic ?? ''} onChange={(e) => scan.edit('has_profile_pic', e.target.value === '' ? undefined : Number(e.target.value))}>
                <option value="">Not known</option>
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

      <LinkForm scan={scan} />
    </div>
  );
}
