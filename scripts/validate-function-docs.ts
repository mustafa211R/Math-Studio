import { FUNCTION_DOCS, PARAM_HELP, parseSignature } from '../src/editor/functionDocs';
import { DATA_FUNCTIONS } from '../src/engine/dataFunctions';
import { evaluateWorksheet } from '../src/engine/evaluate';
import { findCallContext } from '../src/editor/signatureHelp';
let fail = 0; const bad = (m: string) => { fail++; console.error('FAIL', m); };
const names = new Set(FUNCTION_DOCS.map((f) => f.name));
if (names.size !== FUNCTION_DOCS.length) bad('duplicate doc names');
for (const k of Object.keys(DATA_FUNCTIONS)) if (!names.has(k)) bad(`undocumented function: ${k}`);
const missing = new Set<string>();
for (const f of FUNCTION_DOCS) { if (!f.en || !f.ar || !f.example) bad(`${f.name}: missing text`); for (const sig of f.sigs) { const p = parseSignature(sig); if (p.name !== f.name && !f.sigs.some((s) => parseSignature(s).name === f.name)) bad(`${f.name}: sig name`); p.params.forEach((q) => { if (!PARAM_HELP[q.name]) missing.add(q.name); }); } }
if (missing.size) bad(`parameters without help: ${[...missing].join(', ')}`);
// Examples must at least evaluate (skip ones that reference user data)
const skip = /\b(img|cipher)\b/;
for (const f of FUNCTION_DOCS) {
  const ex = f.example.split('  //')[0];
  if (skip.test(ex)) continue;
  const s = evaluateWorksheet(ex.replace(/\\n/g, '\n'), { angleMode: 'rad', precision: 10, numberFormat: 'auto', unitSystem: 'SI', fileId: 'm', filePath: 'm.ms', workspaceFiles: [] } as never);
  const r = s.results.filter((x) => x.kind !== 'empty').at(-1);
  if (!r || r.status === 'error' || (r.status && r.status !== 'ok')) bad(`example fails: ${ex} -> ${r?.error}`);
}
// signature context finder
const ctx = (t: string) => findCallContext(t, t.length);
const c1 = ctx('y = linspace(0, 1, '); if (!(c1 && c1.name === 'linspace' && c1.argIndex === 2)) bad('ctx linspace');
const c2 = ctx('shape([[1,2],[3,'); if (!(c2 && c2.name === 'shape' && c2.argIndex === 0)) bad('ctx nested brackets ' + JSON.stringify(c2));
const c3 = ctx('append(first(a), '); if (!(c3 && c3.name === 'append' && c3.argIndex === 1)) bad('ctx nested call');
const c4 = ctx('x = 5'); if (c4) bad('ctx none');
const c5 = ctx('join(["a,b", '); if (!(c5 && c5.name === 'join' && c5.argIndex === 0)) bad('ctx inside open list is still argument 0');
const c6 = ctx('join(["a,b"], '); if (!(c6 && c6.name === 'join' && c6.argIndex === 1)) bad('ctx strings with comma');
if (fail) process.exit(1); console.log(`function docs: ${FUNCTION_DOCS.length} functions OK`);
