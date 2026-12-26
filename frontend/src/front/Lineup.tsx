import { readAccounts } from '../batch/parseCsv';
import { SAMPLE_CSV } from '../batch/sample';
import { axisRadii } from '../shape/geometry';
import { FormMark } from '../shape/Form';
import './lineup.css';

const ACCOUNTS = readAccounts(SAMPLE_CSV).accounts.flatMap((a) => (a.features ? [{ handle: a.handle, radii: axisRadii(a.features, 'twitter') }] : []));

/** A band of shapes that lies across the edge between two sections and slides sideways as the page scrolls. */
export function Lineup() {
  return (
    <div className="lineup" role="region" aria-label="Accounts in the sample file, drawn as shapes" tabIndex={0}>
      <ul>
        <li className="lineup-note">{ACCOUNTS.length} accounts from the sample CSV</li>
        {ACCOUNTS.map((a) => (
          <li key={a.handle}>
            <FormMark radii={a.radii} size={120} />
            <span className="handle">{a.handle}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
