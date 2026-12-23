/** MATLAB compatibility: matrix syntax and common functions missing from math.js. */
export function normalizeMatlab(line: string): string {
  if (/^\s*%/.test(line)) return line.replace('%', '//');
  if (!line.includes('[') || line.trim().startsWith('//')) return line;
  let out = '', quote = '';
  const open: string[] = [];
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (quote) { out += c; if (c === quote) quote = ''; continue; }
    if (c === '"' || (c === "'" && !/[\w)\]']/.test(line[i - 1] ?? ''))) quote = c;
    else if ('([{'.includes(c)) open.push(c);
    else if (')]}'.includes(c)) open.pop();
    else if (/\s/.test(c) && open[open.length - 1] === '[') {
      const before = out.trimEnd(), after = line.slice(i).trimStart();
      const numbers = /(^|[^\w.])\d+(\.\d+)?$|[\])']$/.test(before) && /^(\d|\.\d|\[|[+-](?=[\w.(]))/.test(after);
      const word = /(?:^|[^\w.])([A-Za-z_]\w*)$/.exec(before)?.[1];
      const next = /^([A-Za-z_]\w*)/.exec(after)?.[1];
      const reserved = /^(to|in|mod|and|or|xor|not)$/;
      const names = !!word && !reserved.test(word) && ((!!next && !reserved.test(next)) || /^(\d|[+-](?=[\w.(]))/.test(after));
      if (numbers || names) { out = before + ','; continue; }
    }
    out += c;
  }
  return out;
}

export function registerMatlab(math: any) {
  const arr = (v: any): any => (v?.toArray ? v.toArray() : v);
  const flat = (v: any): number[] => [arr(v)].flat(Infinity) as number[];
  const mat = (v: any) => math.matrix(v);
  const rows = (v: any): any[][] => { const a = arr(v); return Array.isArray(a[0]) ? a : [a]; };
  const fns: Record<string, Function> = {
    find: (v: any) => mat(flat(v).flatMap((x, i) => (x ? [i + 1] : []))),
    any: (v: any) => flat(v).some(Boolean),
    all: (v: any) => flat(v).every(Boolean),
    nnz: (v: any) => flat(v).filter(Boolean).length,
    numel: (v: any) => (typeof v === 'string' ? v.length : flat(v).length),
    length: (v: any) => (flat(v).length ? Math.max(...math.size(mat(arr(v))).valueOf()) : 0),
    fliplr: (v: any) => { const a = arr(v); return mat(Array.isArray(a[0]) ? a.map((r: any[]) => [...r].reverse()) : [...a].reverse()); },
    flipud: (v: any) => { const a = arr(v); return mat(Array.isArray(a[0]) ? [...a].reverse() : a); },
    rem: (a: number, b: number) => a % b,
    cumprod: (v: any) => { let p = 1; return mat(flat(v).map(x => (p *= x))); },
    triu: (v: any) => mat(rows(v).map((r, i) => r.map((x, j) => (j >= i ? x : 0)))),
    tril: (v: any) => mat(rows(v).map((r, i) => r.map((x, j) => (j <= i ? x : 0)))),
    horzcat: (...m: any[]) => mat(rows(m[0]).map((_, i) => m.flatMap(x => rows(x)[i]))),
    vertcat: (...m: any[]) => mat(m.flatMap(x => rows(x))),
    logspace: (a: number, b: number, n = 50) => mat(Array.from({ length: n }, (_, i) => 10 ** (n === 1 ? b : a + ((b - a) * i) / (n - 1)))),
    trapz: (x: any, y?: any) => {
      const ys = flat(y ?? x), xs = y === undefined ? ys.map((_, i) => i) : flat(x);
      return ys.slice(1).reduce((s, v, i) => s + ((v + ys[i]) / 2) * (xs[i + 1] - xs[i]), 0);
    },
    interp1: (x: any, y: any, q: any) => {
      const xs = flat(x), ys = flat(y);
      const one = (t: number) => {
        const i = xs.findIndex((v, k) => k < xs.length - 1 && t >= v && t <= xs[k + 1]);
        return i < 0 ? NaN : ys[i] + ((ys[i + 1] - ys[i]) * (t - xs[i])) / (xs[i + 1] - xs[i]);
      };
      return typeof q === 'number' ? one(q) : mat(flat(q).map(one));
    },
    polyfit: (x: any, y: any, n: number) => {
      const V = flat(x).map(v => Array.from({ length: n + 1 }, (_, j) => v ** (n - j)));
      const T = math.transpose(V);
      return mat(flat(math.lusolve(math.multiply(T, V), math.multiply(T, flat(y)))));
    },
    eig: (m: any) => mat(flat(math.eigs(mat(arr(m)), { eigenvectors: false }).values)),
    primeFactors: (n: number) => {
      const out: number[] = [];
      for (let p = 2; p * p <= n; p++) while (n % p === 0) { out.push(p); n /= p; }
      if (n > 1) out.push(n);
      return mat(out);
    },
    base: (value: number, target: number, source = 10) => parseInt(String(value), source).toString(target).toUpperCase(),
  };
  math.import(fns, { override: true });
}
