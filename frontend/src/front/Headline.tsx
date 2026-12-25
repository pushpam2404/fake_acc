// Each line with the index of the number its first word takes.
const LINES: ReadonlyArray<[number, ReadonlyArray<string>]> = [[0, ['A fake', 'account']], [2, ['has the', 'wrong', 'shape']]];

/**
 * Each word takes its width from one of the account's numbers, so a lopsided account makes a lopsided headline.
 * Widths average out per line, weighted by letters, so a line stays about as long whichever account is shown.
 */
export function Headline({ radii }: { radii: ReadonlyArray<number> }) {
  return (
    <h1>
      {LINES.map(([first, words]) => {
        const own = words.map((_, i) => radii[(first + i) % radii.length]);
        const letters = words.join('').length;
        const mean = words.reduce((sum, word, i) => sum + own[i] * word.length, 0) / letters;
        return (
          <span key={words[0]} className="head-line">
            {words.map((word, i) => <span key={word} style={{ fontStretch: `${Math.round(Math.min(148, Math.max(66, (own[i] / mean) * 100)))}%` }}>{word} </span>)}
          </span>
        );
      })}
    </h1>
  );
}
