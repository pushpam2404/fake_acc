// The cases backend/seed_cases.py puts in a new database, matched by handle and score.
const SEEDED = new Set([
  'bot987654321 94.7',
  'crypto_guy_99 67.3',
  'official_relief_board_real 88.4',
  'reel_arjun_velani_official 91.2',
  'stockstrading0 82.1',
  'up9o_official_kabir_sen 96.5',
  'meta_ig_bot_farm_49 78.9',
  'free_iphone_giveaway_2024 73.4',
  'infowar_cell_77 85.6',
  'loan_offer_fast_approval 69.8',
]);

export function SampleTag({ handle, score }: { handle: string; score: number }) {
  return SEEDED.has(`${handle} ${score}`) ? <span className="tag">Sample, made up</span> : null;
}
