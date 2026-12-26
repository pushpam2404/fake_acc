import { follow } from '../ui/route';
import { Lineup } from './Lineup';
import { Overlap } from './Overlap';

const TOOL = [
  ['/app', 'Check one account', 'Type the numbers in or paste a profile link. You can save the result as a PDF.'],
  ['/app/batch', 'Check a whole list', 'Upload a CSV with one account per row.'],
  ['/app/cases', 'Follow up', 'Open a case on a flagged account and keep track of it until it’s taken down.'],
] as const;

export function About() {
  return (
    <>
      <Overlap />

      <Lineup />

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
        <p>A student project for Smart India Hackathon problem statement 1775 (ITBP, Ministry of Home Affairs).</p>
      </footer>
    </>
  );
}
