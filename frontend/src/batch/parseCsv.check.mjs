// node src/batch/parseCsv.check.mjs
import assert from 'node:assert/strict';
import { parseCsv, readAccounts } from './parseCsv.ts';

assert.deepEqual(parseCsv('\uFEFFa,b\r\n\r\n"x,1","say ""hi""\nthere"\r\n,\n'), [['a', 'b'], ['x,1', 'say "hi"\nthere'], ['', '']]);
const { accounts } = readAccounts('username,followers,following,post_count,account_age_days\nann,10,0,,\nbo,n/a,abc,1,NA');
assert.deepEqual(accounts[0].features, { followers: 10, following: 0, username: 'ann' });
assert.equal(accounts[1].features, null);
assert.deepEqual(readAccounts('followers\n1').accounts[0], { handle: 'row 1', features: null });
process.stdout.write('parseCsv ok\n');
