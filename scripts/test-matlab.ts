import assert from 'node:assert/strict';
import { evaluateWorksheet } from '../src/engine/evaluate';
const run = (code: string) => evaluateWorksheet(code, {} as never);
const cases: [string, number][] = [
  ['A = [1 2; 3 4]\nr = det(A)', -2], ['v = [1 -2 3]\nr = sum(v)', 2], ['a = 2\nb = 3\nr = sum([a b])', 5],
  ['r = numel(find([1 0 1]))', 2], ['r = trapz([1 2 3])', 4], ['r = interp1([1 2], [10 20], 1.5)', 15],
  ['p = polyfit([0 1 2], [1 3 5], 1)\nr = sum(p)', 3], ['r = rem(-7, 3)', -1], ['% comment\nr = length([1 2; 3 4; 5 6])', 3],
];
let failed = 0;
for (const [code, want] of cases) {
  const r = run(code).results.at(-1)?.text;
  try { assert.ok(Math.abs(Number(r) - want) < 1e-9); } catch { failed++; console.log('FAIL', JSON.stringify(code), r); }
}
console.log(`${cases.length - failed}/${cases.length} MATLAB cases passed`);
process.exit(failed ? 1 : 0);
