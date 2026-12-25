import { outline } from '../shape/geometry';
import { useMembrane } from '../shape/Form';

/** The live shape again, far too big for the page: it moves as the numbers do. */
export function Ghost({ radii }: { radii: ReadonlyArray<number> }) {
  const { ref, initial } = useMembrane(outline(radii));
  return (
    <svg className="ghost" viewBox="-206 -206 412 412" aria-hidden="true">
      <path ref={ref} d={initial} />
    </svg>
  );
}
