// node src/shape/geometry.check.mjs
import assert from 'node:assert/strict';
import { PRESET_ACCOUNTS } from '../presets.ts';
import { AXES, axisKnots, axisRadii, missingAxes, radiusAt, valueAt } from './geometry.ts';

const spread = (r) => Math.max(...r) - Math.min(...r);
const preset = (id) => PRESET_ACCOUNTS.find((p) => p.id === id);
const draw = (id) => axisRadii(preset(id).features, preset(id).platform);
const musicthaman = { followers: 863_000, following: 104, post_count: 1116, has_profile_pic: 1, bio_length: 46, username: 'musicthaman' };

const round = { musicthaman: axisRadii(musicthaman, 'meta'), dev: draw('tw_genuine'), creator: draw('meta_genuine') };
for (const [name, r] of Object.entries(round)) { assert.ok(spread(r) < 0.13, `${name} should be round, spread ${spread(r)}`); }

const odd = ['tw_bot', 'tw_suspicious', 'meta_fake', 'meta_fb_fake'].map((id) => [id, draw(id)]);
for (const [name, r] of odd) { assert.ok(spread(r) > 0.35, `${name} should be lopsided, spread ${spread(r)}`); }
for (const [a, ra] of odd) {
  for (const [b, rb] of odd) { assert.ok(a === b || Math.max(...ra.map((v, i) => Math.abs(v - rb[i]))) > 0.15, `${a} and ${b} look the same`); }
}

for (const features of [musicthaman, ...PRESET_ACCOUNTS.map((p) => p.features), { followers: Number.NaN, following: 5, account_age_days: 0 }]) {
  for (const axis of new Set(Object.values(AXES).flat())) {
    const knots = axisKnots(axis, features);
    for (const [i, [v, r]] of knots.entries()) {
      assert.ok(i === 0 || (v > knots[i - 1][0] && r > knots[i - 1][1]), `${axis} must rise`);
      assert.ok(Math.abs(valueAt(knots, r) - v) < 1e-6 * (1 + v));
    }
    const top = Math.max(...knots.map(([v]) => v));
    for (const v of [0.1, top / 7, top / 2]) { assert.ok(Math.abs(valueAt(knots, radiusAt(knots, v)) - v) < 1e-6 * (1 + v)); }
  }
}

assert.deepEqual(missingAxes({ followers: 1, following: Number.NaN, account_age_days: -1 }, 'twitter'), [1, 2, 3, 4, 5]);
assert.ok(axisRadii({ followers: Number.NaN, following: Number.NaN }, 'meta').every((r) => r === 0.74));
process.stdout.write('geometry ok\n');
