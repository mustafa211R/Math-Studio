import { evaluateWorksheet } from '../src/engine/evaluate';
import * as cat from '../src/data/learningCatalog';
// Every [name, category, signature, example, ...] row in the catalog must run without errors.
const src = (await import('node:fs')).readFileSync('src/data/learningCatalog.ts', 'utf8');
const rows = [...src.matchAll(/^\s*\['([\w.]+)','[^']*','[^']*','((?:[^'\\]|\\.)*)'/gm)];
let bad = 0;
for (const [, name, raw] of rows) {
  const code = raw.replace(/\\(['\\])/g, '$1').replace(/\\n/g, '\n');
  const e = evaluateWorksheet(code, {} as never).results.find((r: any) => r.status === 'error') as any;
  if (e) { bad++; console.log(name, '|', code.slice(0, 60), '|', String(e.error).slice(0, 70)); }
}
console.log(`${rows.length - bad}/${rows.length} examples passed`, Object.keys(cat).length > 0 ? '' : '');
process.exit(bad ? 1 : 0);
