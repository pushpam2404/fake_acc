import type { MouseEvent } from 'react';
import { PRESET_ACCOUNTS } from '../presets';
import { AXES, axisRadii } from '../shape/geometry';
import { Form } from '../shape/Form';
import { navigate } from '../ui/route';

const TOOL = [
  ['/app', 'Check one account', 'Type its numbers, or try a profile link. You get a verdict, a score and the reasons, and can export them as a PDF.'],
  ['/app/batch', 'Check a whole list', 'Upload a CSV with one account per row.'],
  ['/app/cases', 'Follow up', 'Open a case on a flagged account and move it from flagged to under review, report sent and takedown confirmed.'],
] as const;

function follow(e: MouseEvent<HTMLAnchorElement>, to: string) {
  if (e.metaKey || e.ctrlKey || e.shiftKey) { return; }
  e.preventDefault();
  navigate(to);
}

function Specimen({ id, title, children }: { id: string; title: string; children: string }) {
  const preset = PRESET_ACCOUNTS.find((p) => p.id === id);
  if (!preset) { return null; }
  return (
    <figure>
      <Form radii={axisRadii(preset.features, 'twitter')} axes={AXES.twitter} label={`Shape of a demo account: ${title}`} />
      <figcaption><h3>{title}</h3><p>{children}</p></figcaption>
    </figure>
  );
}

export function About() {
  return (
    <>
      <section className="about compare">
        <h2>Even numbers make a round shape. Lopsided ones make spikes.</h2>
        <div>
          <Specimen id="tw_genuine" title="In proportion">850 followers, 320 following, 340 posts, over three years old. A demo account.</Specimen>
          <Specimen id="tw_bot" title="Out of proportion">12 followers, 4,500 following, 5,000 posts, two days old, no bio. A demo account.</Specimen>
        </div>
      </section>

      <section className="about honest">
        <h2>The shape is not the verdict.</h2>
        <div>
          <p>The shape only draws the numbers you give it. A separate machine-learning model scores them, one model for X and one for Instagram and Facebook, and explains itself in plain sentences. Each sentence presses on the part of the shape it is about.</p>
          <p>On accounts held back for testing, the X model was right 89.8% of the time and the Instagram and Facebook model 96.7%. It does get accounts wrong, so treat a verdict as a reason to look closer.</p>
          <p>Reading a profile from its link often fails, especially on X. When it does, the tool says so and asks you for the numbers.</p>
        </div>
      </section>

      <section className="about uses">
        <h2>What you can do</h2>
        <ul>
          {TOOL.map(([to, title, text]) => (
            <li key={to}>
              <a href={to} onClick={(e) => follow(e, to)}><h3>{title}</h3><p>{text}</p></a>
            </li>
          ))}
        </ul>
      </section>

      <footer className="front-foot">
        <p>Built for Smart India Hackathon problem statement 1775 (ITBP, Ministry of Home Affairs). It only analyses accounts; it does not create or run any.</p>
      </footer>
    </>
  );
}
