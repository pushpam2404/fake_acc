import { VERDICTS } from './verdict';
import type { Classification } from './verdict';

export function VerdictTag({ classification }: { classification: Classification }) {
  const { label, Icon } = VERDICTS[classification];
  return (
    <span className="verdict-tag" data-verdict={classification}>
      <Icon size={15} strokeWidth={2.25} /> {label}
    </span>
  );
}
