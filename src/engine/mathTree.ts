/**
 * Recursive Word-style Math Tree data model, bidirectional serializer/parser,
 * and slot navigation helpers. Supports arbitrary nesting (e.g. x^3 inside sqrt,
 * sqrt inside fraction numerator, fractions inside exponents, etc.).
 */

export type MathSlot = MathNode[];

export type MathFnName =
  | 'ln'
  | 'log10'
  | 'log2'
  | 'sin'
  | 'cos'
  | 'tan'
  | 'asin'
  | 'acos'
  | 'atan'
  | 'det'
  | 'factor'
  | 'expand';

export type MathNode =
  | { id: string; type: 'text'; value: string } // single character or short symbol
  | { id: string; type: 'pow'; base: MathSlot; exp: MathSlot }
  | { id: string; type: 'sub'; base: MathSlot; sub: MathSlot }
  | { id: string; type: 'frac'; num: MathSlot; den: MathSlot }
  | { id: string; type: 'sqrt'; rad: MathSlot }
  | { id: string; type: 'nroot'; n: MathSlot; rad: MathSlot }
  | { id: string; type: 'abs'; val: MathSlot }
  | { id: string; type: 'paren'; val: MathSlot }
  | { id: string; type: 'fact'; val: MathSlot }
  | { id: string; type: 'fn'; name: MathFnName; arg: MathSlot }
  | { id: string; type: 'logb'; base: MathSlot; arg: MathSlot }
  | { id: string; type: 'diff'; order: 1 | 2; v: MathSlot; expr: MathSlot }
  | { id: string; type: 'int'; definite: boolean; lo: MathSlot; hi: MathSlot; expr: MathSlot; v: MathSlot }
  | { id: string; type: 'lim'; v: MathSlot; to: MathSlot; expr: MathSlot }
  | { id: string; type: 'bigop'; op: 'sum' | 'prod'; v: MathSlot; lo: MathSlot; hi: MathSlot; expr: MathSlot }
  | { id: string; type: 'binom'; n: MathSlot; r: MathSlot }
  | { id: string; type: 'matrix'; rows: number; cols: number; cells: MathSlot[] }
  | { id: string; type: 'array'; items: MathSlot[] };

export interface TreeCursor {
  slotId: string;
  index: number;
}

export const ROOT_SLOT_ID = 'root';

let idCounter = 1;
export function nextMathId(prefix = 'm'): string {
  idCounter += 1;
  return `${prefix}${idCounter}_${Date.now().toString(36).slice(-3)}`;
}

export function textNodes(str: string): MathNode[] {
  return Array.from(str).map((ch) => ({ id: nextMathId('t'), type: 'text', value: ch }));
}

export function cloneMathTree(nodes: MathNode[]): MathNode[] {
  return JSON.parse(JSON.stringify(nodes)) as MathNode[];
}

export function makeSlotId(nodeId: string, key: string): string {
  return `${nodeId}:${key}`;
}

export interface SlotEntry {
  slotId: string;
  nodes: MathSlot;
  parentNodeId: string | null;
  parentSlotId: string | null;
  parentNodeIndex: number; // index of parentNode inside parentSlot
}

/** Enumerate all slots of a node in visual reading order. */
export function getNodeSlotPairs(node: MathNode): { key: string; slot: MathSlot }[] {
  switch (node.type) {
    case 'text':
      return [];
    case 'pow':
      return [
        { key: 'base', slot: node.base },
        { key: 'exp', slot: node.exp },
      ];
    case 'sub':
      return [
        { key: 'base', slot: node.base },
        { key: 'sub', slot: node.sub },
      ];
    case 'frac':
      return [
        { key: 'num', slot: node.num },
        { key: 'den', slot: node.den },
      ];
    case 'sqrt':
      return [{ key: 'rad', slot: node.rad }];
    case 'nroot':
      return [
        { key: 'n', slot: node.n },
        { key: 'rad', slot: node.rad },
      ];
    case 'abs':
    case 'paren':
    case 'fact':
      return [{ key: 'val', slot: node.val }];
    case 'fn':
      return [{ key: 'arg', slot: node.arg }];
    case 'logb':
      return [
        { key: 'base', slot: node.base },
        { key: 'arg', slot: node.arg },
      ];
    case 'diff':
      return [
        { key: 'v', slot: node.v },
        { key: 'expr', slot: node.expr },
      ];
    case 'int':
      return node.definite
        ? [
            { key: 'lo', slot: node.lo },
            { key: 'hi', slot: node.hi },
            { key: 'expr', slot: node.expr },
            { key: 'v', slot: node.v },
          ]
        : [
            { key: 'expr', slot: node.expr },
            { key: 'v', slot: node.v },
          ];
    case 'lim':
      return [
        { key: 'v', slot: node.v },
        { key: 'to', slot: node.to },
        { key: 'expr', slot: node.expr },
      ];
    case 'bigop':
      return [
        { key: 'v', slot: node.v },
        { key: 'lo', slot: node.lo },
        { key: 'hi', slot: node.hi },
        { key: 'expr', slot: node.expr },
      ];
    case 'binom':
      return [
        { key: 'n', slot: node.n },
        { key: 'r', slot: node.r },
      ];
    case 'matrix':
      return node.cells.map((cell, i) => ({ key: `c${i}`, slot: cell }));
    case 'array':
      return node.items.map((item, i) => ({ key: `i${i}`, slot: item }));
  }
}

/** Depth-first list of all slots in the tree (reading order). */
export function listSlots(root: MathSlot): SlotEntry[] {
  const out: SlotEntry[] = [];
  const walk = (
    slotId: string,
    nodes: MathSlot,
    parentNodeId: string | null,
    parentSlotId: string | null,
    parentNodeIndex: number
  ) => {
    out.push({ slotId, nodes, parentNodeId, parentSlotId, parentNodeIndex });
    nodes.forEach((node, idx) => {
      for (const pair of getNodeSlotPairs(node)) {
        walk(makeSlotId(node.id, pair.key), pair.slot, node.id, slotId, idx);
      }
    });
  };
  walk(ROOT_SLOT_ID, root, null, null, -1);
  return out;
}

export function findSlotEntry(root: MathSlot, slotId: string): SlotEntry | null {
  return listSlots(root).find((s) => s.slotId === slotId) ?? null;
}

/** Return the first empty slot strictly inside a subtree (or null). */
export function findFirstEmptySlot(nodes: MathSlot): string | null {
  for (const node of nodes) {
    for (const pair of getNodeSlotPairs(node)) {
      const sid = makeSlotId(node.id, pair.key);
      if (pair.slot.length === 0) return sid;
      const nested = findFirstEmptySlot(pair.slot);
      if (nested) return nested;
    }
  }
  return null;
}

/** Return the first editable slot id of a newly created structured node. */
export function firstSlotOfNode(node: MathNode): string | null {
  const pairs = getNodeSlotPairs(node);
  if (pairs.length === 0) return null;
  // Prefer the first empty slot (e.g. for pow3 base is empty while exp='3')
  const empty = pairs.find((p) => p.slot.length === 0);
  if (empty) return makeSlotId(node.id, empty.key);
  return makeSlotId(node.id, pairs[0].key);
}

/** Return the last nested slot id of a node (used when stepping left into a structure). */
export function lastSlotEntryOfNode(node: MathNode): { slotId: string; length: number } | null {
  const pairs = getNodeSlotPairs(node);
  if (pairs.length === 0) return null;
  const last = pairs[pairs.length - 1];
  return { slotId: makeSlotId(node.id, last.key), length: last.slot.length };
}

/** Immutably transform a specific slot by id. */
export function updateSlot(
  root: MathSlot,
  targetSlotId: string,
  updater: (slot: MathSlot) => MathSlot
): MathSlot {
  if (targetSlotId === ROOT_SLOT_ID) {
    return updater(root);
  }
  const mapNodes = (nodes: MathSlot): MathSlot =>
    nodes.map((node) => {
      if (node.type === 'text') return node;
      const pairs = getNodeSlotPairs(node);
      let changed = false;
      const nextNode: Record<string, unknown> = { ...node };
      for (const pair of pairs) {
        const sid = makeSlotId(node.id, pair.key);
        const updated = sid === targetSlotId ? updater(pair.slot) : mapNodes(pair.slot);
        if (updated !== pair.slot) {
          changed = true;
          if (node.type === 'matrix') {
            const idx = Number(pair.key.slice(1));
            const nextCells = Array.isArray(nextNode.cells)
              ? [...(nextNode.cells as MathSlot[])]
              : [...node.cells];
            nextCells[idx] = updated;
            nextNode.cells = nextCells;
          } else if (node.type === 'array') {
            const idx = Number(pair.key.slice(1));
            const nextItems = Array.isArray(nextNode.items) ? [...(nextNode.items as MathSlot[])] : [...node.items];
            nextItems[idx] = updated;
            nextNode.items = nextItems;
          } else {
            nextNode[pair.key] = updated;
          }
        }
      }
      return changed ? (nextNode as unknown as MathNode) : node;
    });
  return mapNodes(root);
}

/** Remove a node by id anywhere in the tree. */
export function removeNodeById(root: MathSlot, nodeId: string): MathSlot {
  const walk = (nodes: MathSlot): MathSlot => {
    const out: MathNode[] = [];
    for (const node of nodes) {
      if (node.id === nodeId) continue;
      if (node.type === 'text') {
        out.push(node);
        continue;
      }
      const nextNode: Record<string, unknown> = { ...node };
      for (const pair of getNodeSlotPairs(node)) {
        if (node.type === 'matrix') {
          const idx = Number(pair.key.slice(1));
          const nextCells = Array.isArray(nextNode.cells)
            ? [...(nextNode.cells as MathSlot[])]
            : [...node.cells];
          nextCells[idx] = walk(pair.slot);
          nextNode.cells = nextCells;
        } else if (node.type === 'array') {
          const idx = Number(pair.key.slice(1));
          const nextItems = Array.isArray(nextNode.items) ? [...(nextNode.items as MathSlot[])] : [...node.items];
          nextItems[idx] = walk(pair.slot);
          nextNode.items = nextItems;
        } else {
          nextNode[pair.key] = walk(pair.slot);
        }
      }
      out.push(nextNode as unknown as MathNode);
    }
    return out;
  };
  return walk(root);
}

/** Insert nodes at a given cursor and return the new tree + updated cursor. */
export function insertAtCursor(
  root: MathSlot,
  cursor: TreeCursor,
  toInsert: MathNode[]
): { nodes: MathSlot; cursor: TreeCursor } {
  const safeIdx = Math.max(0, cursor.index);
  const nextNodes = updateSlot(root, cursor.slotId, (slot) => {
    const idx = Math.min(safeIdx, slot.length);
    return [...slot.slice(0, idx), ...toInsert, ...slot.slice(idx)];
  });

  // If inserting a structured node with slots, automatically step right into its first empty box!
  if (toInsert.length === 1 && toInsert[0].type !== 'text') {
    const inner = firstSlotOfNode(toInsert[0]);
    if (inner) {
      const innerEntry = findSlotEntry(nextNodes, inner);
      return {
        nodes: nextNodes,
        cursor: { slotId: inner, index: innerEntry ? innerEntry.nodes.length : 0 },
      };
    }
  }
  return {
    nodes: nextNodes,
    cursor: { slotId: cursor.slotId, index: safeIdx + toInsert.length },
  };
}

/** Extract the preceding token run right before `index` (for Word-style `x^` or `a/` auto-wrapping). */
export function splitPrecedingToken(slot: MathSlot, index: number): { before: MathSlot; token: MathSlot } {
  if (index <= 0) return { before: slot.slice(0, 0), token: [] };
  const prev = slot[index - 1];
  // If right after a structured node (like paren, sqrt, frac, fn), wrap just that node
  if (prev.type !== 'text') {
    return { before: slot.slice(0, index - 1), token: [prev] };
  }
  // Collect contiguous letters/digits/dots/Arabic letters/Greek symbols
  let start = index - 1;
  const isTokenChar = (n: MathNode) =>
    n.type === 'text' && /[A-Za-z0-9._\u0600-\u06FFπθαβγΔλμσφω]/.test(n.value);
  if (!isTokenChar(prev)) {
    return { before: slot.slice(0, index), token: [] };
  }
  while (start > 0 && isTokenChar(slot[start - 1])) start -= 1;
  return { before: slot.slice(0, start), token: slot.slice(start, index) };
}

/** Create a live structured MathNode when a user clicks any symbol from the sidebar or (x) window. */
export function createNodeFromSymbol(text: string, latexTemplate?: string): MathNode[] | null {
  const lt = (latexTemplate ?? '').trim();
  const tx = text.trim();

  if (lt === '\\placeholder{}^{\\placeholder{2}}' || tx === 'x^2') {
    return [{ id: nextMathId('p'), type: 'pow', base: [], exp: textNodes('2') }];
  }
  if (lt === '\\placeholder{}^{\\placeholder{3}}') {
    return [{ id: nextMathId('p'), type: 'pow', base: [], exp: textNodes('3') }];
  }
  if (lt === '\\placeholder{}^{\\placeholder{}}' || tx === 'x^3') {
    return [{ id: nextMathId('p'), type: 'pow', base: [], exp: [] }];
  }
  if (lt === '\\placeholder{}^{\\placeholder{-1}}' || tx === 'x^-1') {
    return [{ id: nextMathId('p'), type: 'pow', base: [], exp: textNodes('-1') }];
  }
  if (lt === '\\placeholder{}_{\\placeholder{}}' || tx === 'x_1') {
    return [{ id: nextMathId('s'), type: 'sub', base: [], sub: [] }];
  }
  if (lt === '\\left(\\placeholder{}\\right)' || tx === '(x)') {
    return [{ id: nextMathId('pr'), type: 'paren', val: [] }];
  }
  if (lt === '\\sqrt{\\placeholder{}}') {
    return [{ id: nextMathId('rt'), type: 'sqrt', rad: [] }];
  }
  if (lt === '\\sqrt[\\placeholder{3}]{\\placeholder{}}') {
    return [{ id: nextMathId('rt'), type: 'nroot', n: textNodes('3'), rad: [] }];
  }
  if (lt === '\\sqrt[\\placeholder{}]{\\placeholder{}}') {
    return [{ id: nextMathId('rt'), type: 'nroot', n: [], rad: [] }];
  }
  if (lt === 'e^{\\placeholder{}}') {
    return [{ id: nextMathId('p'), type: 'pow', base: textNodes('e'), exp: [] }];
  }
  if (lt === '10^{\\placeholder{}}') {
    return [{ id: nextMathId('p'), type: 'pow', base: textNodes('10'), exp: [] }];
  }
  if (lt === '2^{\\placeholder{}}') {
    return [{ id: nextMathId('p'), type: 'pow', base: textNodes('2'), exp: [] }];
  }
  if (lt === '\\left|\\placeholder{}\\right|') {
    return [{ id: nextMathId('ab'), type: 'abs', val: [] }];
  }
  if (lt === '\\placeholder{}!') {
    return [{ id: nextMathId('fc'), type: 'fact', val: [] }];
  }
  if (lt === '\\frac{\\placeholder{}}{\\placeholder{}}' || tx === '(1)/(2)') {
    return [{ id: nextMathId('fr'), type: 'frac', num: [], den: [] }];
  }
  if (lt === '\\frac{\\placeholder{} + \\placeholder{}}{\\placeholder{}}') {
    return [{ id: nextMathId('fr'), type: 'frac', num: textNodes('+'), den: [] }];
  }
  if (lt === '\\placeholder{} + \\placeholder{}i') {
    return textNodes('+i');
  }
  if (lt === '\\binom{\\placeholder{}}{\\placeholder{}}') {
    return [{ id: nextMathId('bn'), type: 'binom', n: [], r: [] }];
  }
  if (lt.startsWith('\\frac{d}{d\\placeholder{x}}')) {
    return [{ id: nextMathId('df'), type: 'diff', order: 1, v: textNodes('x'), expr: [] }];
  }
  if (lt.startsWith('\\frac{d^{2}}{d\\placeholder{x}^{2}}')) {
    return [{ id: nextMathId('df'), type: 'diff', order: 2, v: textNodes('x'), expr: [] }];
  }
  if (lt === '\\int \\placeholder{}\\,d\\placeholder{x}') {
    return [{ id: nextMathId('in'), type: 'int', definite: false, lo: [], hi: [], expr: [], v: textNodes('x') }];
  }
  if (lt.startsWith('\\int_{\\placeholder{}}^{\\placeholder{}}')) {
    return [{ id: nextMathId('in'), type: 'int', definite: true, lo: [], hi: [], expr: [], v: textNodes('x') }];
  }
  if (lt.startsWith('\\lim_')) {
    return [{ id: nextMathId('lm'), type: 'lim', v: textNodes('x'), to: [], expr: [] }];
  }
  if (lt.startsWith('\\sum_')) {
    return [{ id: nextMathId('bg'), type: 'bigop', op: 'sum', v: textNodes('k'), lo: textNodes('1'), hi: [], expr: [] }];
  }
  if (lt.startsWith('\\prod_')) {
    return [{ id: nextMathId('bg'), type: 'bigop', op: 'prod', v: textNodes('k'), lo: textNodes('1'), hi: [], expr: [] }];
  }
  if (lt === '\\ln\\left(\\placeholder{}\\right)') return [{ id: nextMathId('fn'), type: 'fn', name: 'ln', arg: [] }];
  if (lt === '\\log_{10}\\left(\\placeholder{}\\right)') return [{ id: nextMathId('fn'), type: 'fn', name: 'log10', arg: [] }];
  if (lt === '\\log_{2}\\left(\\placeholder{}\\right)') return [{ id: nextMathId('fn'), type: 'fn', name: 'log2', arg: [] }];
  if (lt === '\\log_{\\placeholder{}}\\left(\\placeholder{}\\right)') {
    return [{ id: nextMathId('lg'), type: 'logb', base: [], arg: [] }];
  }
  if (lt === '\\sin\\left(\\placeholder{}\\right)') return [{ id: nextMathId('fn'), type: 'fn', name: 'sin', arg: [] }];
  if (lt === '\\cos\\left(\\placeholder{}\\right)') return [{ id: nextMathId('fn'), type: 'fn', name: 'cos', arg: [] }];
  if (lt === '\\tan\\left(\\placeholder{}\\right)') return [{ id: nextMathId('fn'), type: 'fn', name: 'tan', arg: [] }];
  if (lt === '\\arcsin\\left(\\placeholder{}\\right)') return [{ id: nextMathId('fn'), type: 'fn', name: 'asin', arg: [] }];
  if (lt === '\\arccos\\left(\\placeholder{}\\right)') return [{ id: nextMathId('fn'), type: 'fn', name: 'acos', arg: [] }];
  if (lt === '\\arctan\\left(\\placeholder{}\\right)') return [{ id: nextMathId('fn'), type: 'fn', name: 'atan', arg: [] }];
  if (lt === '\\det\\left(\\placeholder{}\\right)') return [{ id: nextMathId('fn'), type: 'fn', name: 'det', arg: [] }];
  if (lt.includes('\\begin{bmatrix}')) {
    const matrixMatch = lt.match(/\\begin\{[pbvB]?matrix\}([\s\S]*?)\\end\{[pbvB]?matrix\}/);
    const body = matrixMatch?.[1] ?? '';
    const rowParts = body.split(/\\\\/);
    const rows = Math.max(1, rowParts.length);
    const cols = Math.max(1, ...rowParts.map((row) => row.split('&').length));
    return [{ id: nextMathId('mx'), type: 'matrix', rows, cols, cells: Array.from({ length: rows * cols }, () => []) }];
  }
  if (lt.startsWith('f\\left(\\placeholder{x}\\right)')) {
    return [
      ...textNodes('f(x) = '),
    ];
  }

  // Inline mathematical symbols/constants inserted directly into the active slot
  const inlineMap: Record<string, string> = {
    '\\pi': 'π',
    '\\infty': '∞',
    '\\div': '÷',
    '\\cdot ': '×',
    '\\cdot': '×',
    '\\pm ': '±',
    '\\neq ': '≠',
    '\\leq ': '≤',
    '\\geq ': '≥',
    '\\approx ': '≈',
    '\\alpha ': 'α',
    '\\beta ': 'β',
    '\\theta ': 'θ',
    '\\mu ': 'μ',
    '\\phi ': 'φ',
    '\\Delta ': 'Δ',
    '\\lambda ': 'λ',
    '\\omega ': 'ω',
    '\\cup ': '∪',
    '\\cap ': '∩',
    '\\setminus ': '∖',
    '\\subseteq ': '⊆',
    '\\in ': '∈',
    '\\notin ': '∉',
    '\\emptyset': '∅',
    '\\forall ': '∀',
    '\\exists ': '∃',
    '\\Rightarrow ': '⇒',
    '\\angle ': '∠',
    '\\perp ': '⊥',
    '\\parallel ': '∥',
    'e': 'e',
    '=': '=',
    '<': '<',
    '>': '>',
  };
  if (lt && lt in inlineMap) {
    return textNodes(inlineMap[lt]);
  }
  if (tx === 'س' || tx === 'ص' || tx === 'ع' || tx === 'pi' || tx === 'e' || tx === 'Infinity') {
    return textNodes(tx === 'pi' ? 'π' : tx === 'Infinity' ? '∞' : tx);
  }
  // Template-free clickable symbols while already editing a nested tree: parse expression!
  if (lt.length === 0 && tx && !tx.includes('\n') && !tx.startsWith('plot ') && !tx.includes('3d(')) {
    const parsed = exprToMathTree(tx);
    if (parsed.length > 0) return parsed;
  }
  return null;
}

/** Check if a serialized expression is atomic (no outer parens needed for exponent/fraction). */
function isAtomicExpr(s: string): boolean {
  const t = s.trim();
  if (!t) return true;
  if (/^[A-Za-z0-9.\u0600-\u06FF_]+$/.test(t)) return true;
  if (/^\([^()]+\)$/.test(t)) return true;
  if (/^[A-Za-z_]\w*\([^()]*\)$/.test(t)) return true;
  return false;
}

function normalizeTextForExpr(raw: string): string {
  return raw
    .replace(/×/g, '*')
    .replace(/·/g, '*')
    .replace(/÷/g, '/')
    .replace(/−/g, '-')
    .replace(/π/g, 'pi')
    .replace(/∞/g, 'Infinity')
    .replace(/≤/g, '<=')
    .replace(/≥/g, '>=')
    .replace(/≠/g, '!=')
    .replace(/±/g, '+-')
    .replace(/²/g, '^2')
    .replace(/³/g, '^3');
}

/** Serialize a recursive MathSlot into clean MathStudio executable code. */
export function mathTreeToExpr(slot: MathSlot): string {
  const raw = slot.map((node) => nodeToExpr(node)).join('');
  return normalizeTextForExpr(raw).replace(/\s+/g, ' ').trim();
}

function nodeToExpr(node: MathNode): string {
  switch (node.type) {
    case 'text':
      return node.value;
    case 'pow': {
      const b = mathTreeToExpr(node.base);
      const e = mathTreeToExpr(node.exp);
      if (!b || !e) return '';
      const bOut = isAtomicExpr(b) ? b : `(${b})`;
      const eSimple = isAtomicExpr(e) || /^-\d+(\.\d+)?$/.test(e) || /^-[A-Za-z\u0600-\u06FF]$/.test(e);
      const eOut = eSimple ? e : `(${e})`;
      return `${bOut}^${eOut}`;
    }
    case 'sub': {
      const b = mathTreeToExpr(node.base);
      const s = mathTreeToExpr(node.sub);
      if (!b || !s) return b || s;
      return `${b}_${s}`;
    }
    case 'frac': {
      const n = mathTreeToExpr(node.num);
      const d = mathTreeToExpr(node.den);
      if (!n || !d) return '';
      const nOut = isAtomicExpr(n) ? n : `(${n})`;
      const dOut = isAtomicExpr(d) ? d : `(${d})`;
      return `${nOut}/${dOut}`;
    }
    case 'sqrt': {
      const r = mathTreeToExpr(node.rad);
      return r ? `sqrt(${r})` : '';
    }
    case 'nroot': {
      const n = mathTreeToExpr(node.n);
      const r = mathTreeToExpr(node.rad);
      if (!n || !r) return '';
      return n === '3' ? `cbrt(${r})` : `nroot(${r}, ${n})`;
    }
    case 'abs': {
      const v = mathTreeToExpr(node.val);
      return v ? `abs(${v})` : '';
    }
    case 'paren': {
      const v = mathTreeToExpr(node.val);
      return `(${v})`;
    }
    case 'fact': {
      const v = mathTreeToExpr(node.val);
      if (!v) return '';
      return isAtomicExpr(v) ? `${v}!` : `(${v})!`;
    }
    case 'fn': {
      const a = mathTreeToExpr(node.arg);
      return a ? `${node.name}(${a})` : '';
    }
    case 'logb': {
      const b = mathTreeToExpr(node.base);
      const a = mathTreeToExpr(node.arg);
      return b && a ? `log(${a}, ${b})` : '';
    }
    case 'diff': {
      const e = mathTreeToExpr(node.expr);
      const v = mathTreeToExpr(node.v) || 'x';
      if (!e) return '';
      return node.order === 2 ? `diff(${e}, ${v}, 2)` : `diff(${e}, ${v})`;
    }
    case 'int': {
      const e = mathTreeToExpr(node.expr);
      const v = mathTreeToExpr(node.v) || 'x';
      if (!e) return '';
      if (node.definite) {
        const lo = mathTreeToExpr(node.lo);
        const hi = mathTreeToExpr(node.hi);
        if (!lo || !hi) return '';
        return `integrate(${e}, ${v}, ${lo}, ${hi})`;
      }
      return `integrate(${e}, ${v})`;
    }
    case 'lim': {
      const e = mathTreeToExpr(node.expr);
      const v = mathTreeToExpr(node.v) || 'x';
      const to = mathTreeToExpr(node.to);
      return e && to ? `lim(${e}, ${v}, ${to})` : '';
    }
    case 'bigop': {
      const e = mathTreeToExpr(node.expr);
      const v = mathTreeToExpr(node.v) || 'k';
      const lo = mathTreeToExpr(node.lo);
      const hi = mathTreeToExpr(node.hi);
      return e && lo && hi ? `${node.op}(${e}, ${v}, ${lo}, ${hi})` : '';
    }
    case 'binom': {
      const n = mathTreeToExpr(node.n);
      const r = mathTreeToExpr(node.r);
      return n && r ? `nCr(${n}, ${r})` : '';
    }
    case 'array': {
      const values = node.items.map((item) => mathTreeToExpr(item));
      if (values.some((value) => !value)) return '';
      return `[${values.join(', ')}]`;
    }
    case 'matrix': {
      const rows: string[] = [];
      for (let r = 0; r < node.rows; r += 1) {
        const vals: string[] = [];
        for (let c = 0; c < node.cols; c += 1) {
          const v = mathTreeToExpr(node.cells[r * node.cols + c]);
          if (!v) return '';
          vals.push(v);
        }
        rows.push(vals.join(', '));
      }
      return `[${rows.join('; ')}]`;
    }
  }
}

/** Check if every slot in a tree is non-empty (ignoring pure whitespace). */
export function hasEmptySlots(nodes: MathSlot): boolean {
  return findFirstEmptySlot(nodes) !== null;
}

/** Split top-level comma arguments respecting nested parentheses/brackets. */
function splitTopLevelCommas(input: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < input.length; i += 1) {
    const ch = input[i];
    if (ch === '(' || ch === '[' || ch === '{') depth += 1;
    else if (ch === ')' || ch === ']' || ch === '}') depth = Math.max(0, depth - 1);
    else if (ch === ',' && depth === 0) {
      parts.push(input.slice(start, i).trim());
      start = i + 1;
    }
  }
  parts.push(input.slice(start).trim());
  return parts;
}

/** Match closing paren index for an opening paren at `openIdx`. */
function findClosing(s: string, openIdx: number, openCh: string, closeCh: string): number {
  let depth = 0;
  for (let i = openIdx; i < s.length; i += 1) {
    if (s[i] === openCh) depth += 1;
    else if (s[i] === closeCh) {
      depth -= 1;
      if (depth === 0) return i;
    }
  }
  return -1;
}

const KNOWN_FN_SET = new Set<MathFnName>([
  'ln',
  'log10',
  'log2',
  'sin',
  'cos',
  'tan',
  'asin',
  'acos',
  'atan',
  'det',
  'factor',
  'expand',
]);

/**
 * Full recursive parser: converts ANY MathStudio expression (including nested
 * powers, roots, fractions, calculus, trig, logs, matrices, Arabic variables)
 * back into a live Word-style MathNode[] tree with ZERO raw `^` or `/`.
 */
export function exprToMathTree(raw: string): MathSlot {
  const input = raw.trim();
  if (!input) return [];

  // Preserve leading command words like `solve ` while parsing the math body visually
  const cmdMatch = input.match(/^(solve|حل|simplify|بسط)\s+([\s\S]+)$/i);
  if (cmdMatch) {
    return [...textNodes(`${cmdMatch[1]} `), ...exprToMathTree(cmdMatch[2])];
  }

  // Parse every bracketed array recursively. This supports vectors, rectangular
  // matrices, ragged rows, and tensors of any rank (3D, 4D, ...), without
  // flattening dimensions or assuming every row has the same length.
  if (input.startsWith('[') && input.endsWith(']') && findClosing(input, 0, '[', ']') === input.length - 1) {
    const body = input.slice(1, -1).trim();
    const rowParts = splitTopLevelChar(body, ';').filter((part) => part.length > 0);
    const itemParts = rowParts.length > 1
      ? rowParts.map((row) => `[${splitTopLevelCommas(row).join(', ')}]`)
      : (body ? splitTopLevelCommas(body) : []);
    return [{
      id: nextMathId('ar'),
      type: 'array',
      items: itemParts.map((item) => exprToMathTree(item)),
    }];
  }

  // Handle top-level comparisons / assignment `lhs op rhs`
  const topOpIdx = findTopLevelRelation(input);
  if (topOpIdx) {
    const left = input.slice(0, topOpIdx.start).trim();
    const right = input.slice(topOpIdx.end).trim();
    const opDisplay =
      topOpIdx.op === '<=' ? '≤' : topOpIdx.op === '>=' ? '≥' : topOpIdx.op === '!=' ? '≠' : topOpIdx.op;
    return [
      ...exprToMathTree(left),
      ...textNodes(` ${opDisplay} `),
      ...exprToMathTree(right),
    ];
  }

  // Handle addition / subtraction (top-level left-to-right)
  const addTerms = splitTopLevelAddSub(input);
  if (addTerms.length > 1) {
    const out: MathNode[] = [];
    addTerms.forEach((part, idx) => {
      if (idx > 0) {
        out.push(...textNodes(` ${part.sign} `));
      } else if (part.sign === '-') {
        out.push(...textNodes('-'));
      }
      out.push(...exprToMathTree(part.term));
    });
    return out;
  }

  // Handle top-level division (visual fraction!) — skip unit strings like `5 m/s`
  const divIdx = findTopLevelLastOp(input, ['/']);
  if (divIdx !== -1 && !isLikelyUnitSlash(input, divIdx)) {
    const numStr = stripOuterParens(input.slice(0, divIdx).trim());
    const denStr = stripOuterParens(input.slice(divIdx + 1).trim());
    if (numStr && denStr) {
      return [
        {
          id: nextMathId('fr'),
          type: 'frac',
          num: exprToMathTree(numStr),
          den: exprToMathTree(denStr),
        },
      ];
    }
  }

  // Handle top-level multiplication `*`
  const mulParts = splitTopLevelChar(input, '*');
  if (mulParts.length > 1) {
    const out: MathNode[] = [];
    mulParts.forEach((part, idx) => {
      if (idx > 0) out.push(...textNodes(' × '));
      out.push(...exprToMathTree(part));
    });
    return out;
  }

  // Handle exponentiation `^` (right-associative: find FIRST top-level `^`)
  const powIdx = findTopLevelFirstOp(input, ['^']);
  if (powIdx !== -1) {
    // Keep explicit base parentheses as a `paren` node so reopening a power
    // renders (x + 1)ⁿ rather than silently dropping the grouping.
    const baseStr = input.slice(0, powIdx).trim();
    const expStr = stripOuterParens(input.slice(powIdx + 1).trim());
    if (baseStr && expStr) {
      return [
        {
          id: nextMathId('p'),
          type: 'pow',
          base: exprToMathTree(baseStr),
          exp: exprToMathTree(expStr),
        },
      ];
    }
  }

  // Handle implicit multiplication between coefficient and variable/group like `2x` or `2sqrt(x)` or `2(x+1)`
  const implicit = input.match(/^(\d+(?:\.\d+)?)([A-Za-z\u0600-\u06FF(].+)$/);
  if (implicit && !/^\d+e[+-]?\d+$/i.test(input)) {
    return [...textNodes(implicit[1]), ...exprToMathTree(implicit[2])];
  }

  // Handle postfix factorial `expr!`
  if (input.endsWith('!') && !input.endsWith('!=')) {
    const inner = stripOuterParens(input.slice(0, -1).trim());
    if (inner) {
      return [{ id: nextMathId('fc'), type: 'fact', val: exprToMathTree(inner) }];
    }
  }

  // Handle outer parentheses `(expr)`
  if (input.startsWith('(') && input.endsWith(')') && findClosing(input, 0, '(', ')') === input.length - 1) {
    return [{ id: nextMathId('pr'), type: 'paren', val: exprToMathTree(input.slice(1, -1)) }];
  }

  // Handle outer absolute bars `|expr|`
  if (input.startsWith('|') && input.endsWith('|') && input.indexOf('|', 1) === input.length - 1) {
    return [{ id: nextMathId('ab'), type: 'abs', val: exprToMathTree(input.slice(1, -1)) }];
  }

  // Handle structured function calls
  const fnMatch = input.match(/^([A-Za-z_][A-Za-z0-9_]*)\(([\s\S]*)\)$/);
  if (fnMatch) {
    const name = fnMatch[1];
    const argsStr = fnMatch[2];
    const closeIdx = findClosing(input, name.length, '(', ')');
    if (closeIdx === input.length - 1) {
      const args = splitTopLevelCommas(argsStr);
      if ((name === 'tensor' || name === 'matrix') && args.length === 1) {
        return [...textNodes(`${name}(`), ...exprToMathTree(args[0]), ...textNodes(')')];
      }
      if (name === 'sqrt' && args.length === 1) {
        return [{ id: nextMathId('rt'), type: 'sqrt', rad: exprToMathTree(args[0]) }];
      }
      if (name === 'cbrt' && args.length === 1) {
        return [{ id: nextMathId('rt'), type: 'nroot', n: textNodes('3'), rad: exprToMathTree(args[0]) }];
      }
      if (name === 'nroot' && args.length === 2) {
        return [{ id: nextMathId('rt'), type: 'nroot', n: exprToMathTree(args[1]), rad: exprToMathTree(args[0]) }];
      }
      if (name === 'abs' && args.length === 1) {
        return [{ id: nextMathId('ab'), type: 'abs', val: exprToMathTree(args[0]) }];
      }
      if (name === 'log' && args.length === 2) {
        return [{ id: nextMathId('lg'), type: 'logb', base: exprToMathTree(args[1]), arg: exprToMathTree(args[0]) }];
      }
      if (name === 'log' && args.length === 1) {
        return [{ id: nextMathId('fn'), type: 'fn', name: 'log10', arg: exprToMathTree(args[0]) }];
      }
      if (name === 'diff' && (args.length === 2 || args.length === 3)) {
        const order = args.length === 3 && args[2].trim() === '2' ? 2 : 1;
        return [{ id: nextMathId('df'), type: 'diff', order, v: exprToMathTree(args[1]), expr: exprToMathTree(args[0]) }];
      }
      if (name === 'integrate' && args.length === 2) {
        return [{ id: nextMathId('in'), type: 'int', definite: false, lo: [], hi: [], expr: exprToMathTree(args[0]), v: exprToMathTree(args[1]) }];
      }
      if (name === 'integrate' && args.length === 4) {
        return [
          {
            id: nextMathId('in'),
            type: 'int',
            definite: true,
            expr: exprToMathTree(args[0]),
            v: exprToMathTree(args[1]),
            lo: exprToMathTree(args[2]),
            hi: exprToMathTree(args[3]),
          },
        ];
      }
      if (name === 'lim' && args.length === 3) {
        return [{ id: nextMathId('lm'), type: 'lim', expr: exprToMathTree(args[0]), v: exprToMathTree(args[1]), to: exprToMathTree(args[2]) }];
      }
      if ((name === 'sum' || name === 'prod') && args.length === 4) {
        return [
          {
            id: nextMathId('bg'),
            type: 'bigop',
            op: name,
            expr: exprToMathTree(args[0]),
            v: exprToMathTree(args[1]),
            lo: exprToMathTree(args[2]),
            hi: exprToMathTree(args[3]),
          },
        ];
      }
      if (name === 'nCr' && args.length === 2) {
        return [{ id: nextMathId('bn'), type: 'binom', n: exprToMathTree(args[0]), r: exprToMathTree(args[1]) }];
      }
      if (KNOWN_FN_SET.has(name as MathFnName) && args.length === 1) {
        return [{ id: nextMathId('fn'), type: 'fn', name: name as MathFnName, arg: exprToMathTree(args[0]) }];
      }
    }
  }

  // Handle mathematical sequence/variable subscripts in both common source
  // spellings: `x_n`, `x_5`, and `x_{n}`. A double underscore (`x__n`) is
  // intentionally not matched; it remains one ordinary programming name.
  const subM = input.match(/^([A-Za-z\u0600-\u06FF][A-Za-z0-9\u0600-\u06FF]*)_(?:\{([A-Za-z0-9\u0600-\u06FF]+)\}|([A-Za-z0-9\u0600-\u06FF]+))$/);
  if (subM) {
    const subscript = subM[2] ?? subM[3];
    return [{ id: nextMathId('s'), type: 'sub', base: textNodes(subM[1]), sub: textNodes(subscript) }];
  }

  // Constant pretty display
  if (input === 'pi') return textNodes('π');
  if (input === 'Infinity') return textNodes('∞');

  return textNodes(input);
}

function stripOuterParens(s: string): string {
  let out = s.trim();
  while (out.startsWith('(') && out.endsWith(')') && findClosing(out, 0, '(', ')') === out.length - 1) {
    out = out.slice(1, -1).trim();
  }
  return out;
}

function isLikelyUnitSlash(input: string, idx: number): boolean {
  const before = input.slice(0, idx).trim();
  const after = input.slice(idx + 1).trim();
  return /\b(m|km|cm|mm|g|kg|J|N|W|V|A|C|L|mol)$/.test(before) && /^(s|min|h|hr|m|L|mol|kg)(\^\d+)?\b/.test(after);
}

function findTopLevelRelation(s: string): { start: number; end: number; op: string } | null {
  let depth = 0;
  let barOpen = false;
  for (let i = 0; i < s.length; i += 1) {
    const ch = s[i];
    if (ch === '(' || ch === '[' || ch === '{') depth += 1;
    else if (ch === ')' || ch === ']' || ch === '}') depth = Math.max(0, depth - 1);
    else if (ch === '|') barOpen = !barOpen;
    else if (depth === 0 && !barOpen) {
      const two = s.slice(i, i + 2);
      if (two === '<=' || two === '>=' || two === '!=') return { start: i, end: i + 2, op: two };
      if (ch === '=' || ch === '<' || ch === '>') {
        // Skip chemistry arrow `->` / `<=>`
        if (ch === '>' && i > 0 && s[i - 1] === '-') continue;
        if (ch === '<' && s.slice(i, i + 3) === '<=>') continue;
        return { start: i, end: i + 1, op: ch };
      }
    }
  }
  return null;
}

function splitTopLevelAddSub(s: string): { sign: '+' | '-'; term: string }[] {
  const out: { sign: '+' | '-'; term: string }[] = [];
  let depth = 0;
  let barOpen = false;
  let start = 0;
  let currentSign: '+' | '-' = '+';

  for (let i = 0; i < s.length; i += 1) {
    const ch = s[i];
    if (ch === '(' || ch === '[' || ch === '{') depth += 1;
    else if (ch === ')' || ch === ']' || ch === '}') depth = Math.max(0, depth - 1);
    else if (ch === '|') barOpen = !barOpen;
    else if (depth === 0 && !barOpen && (ch === '+' || ch === '-')) {
      const prev = s.slice(0, i).trimEnd();
      const prevCh = prev[prev.length - 1] ?? '';
      // Skip unary sign at start or right after operator / scientific notation `1e-5`
      if (i === 0 || !prev || '+-*/^([,{=<>'.includes(prevCh) || (/[0-9]e$/i.test(prev))) {
        if (i === 0 && ch === '-') {
          currentSign = '-';
          start = 1;
        }
        continue;
      }
      out.push({ sign: currentSign, term: s.slice(start, i).trim() });
      currentSign = ch as '+' | '-';
      start = i + 1;
    }
  }
  const tail = s.slice(start).trim();
  if (tail) out.push({ sign: currentSign, term: tail });
  return out;
}

function splitTopLevelChar(s: string, op: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let barOpen = false;
  let start = 0;
  for (let i = 0; i < s.length; i += 1) {
    const ch = s[i];
    if (ch === '(' || ch === '[' || ch === '{') depth += 1;
    else if (ch === ')' || ch === ']' || ch === '}') depth = Math.max(0, depth - 1);
    else if (ch === '|') barOpen = !barOpen;
    else if (depth === 0 && !barOpen && ch === op) {
      out.push(s.slice(start, i).trim());
      start = i + 1;
    }
  }
  out.push(s.slice(start).trim());
  return out;
}

function findTopLevelLastOp(s: string, ops: string[]): number {
  let depth = 0;
  let barOpen = false;
  let found = -1;
  for (let i = 0; i < s.length; i += 1) {
    const ch = s[i];
    if (ch === '(' || ch === '[' || ch === '{') depth += 1;
    else if (ch === ')' || ch === ']' || ch === '}') depth = Math.max(0, depth - 1);
    else if (ch === '|') barOpen = !barOpen;
    else if (depth === 0 && !barOpen && ops.includes(ch)) {
      found = i;
    }
  }
  return found;
}

function findTopLevelFirstOp(s: string, ops: string[]): number {
  let depth = 0;
  let barOpen = false;
  for (let i = 0; i < s.length; i += 1) {
    const ch = s[i];
    if (ch === '(' || ch === '[' || ch === '{') depth += 1;
    else if (ch === ')' || ch === ']' || ch === '}') depth = Math.max(0, depth - 1);
    else if (ch === '|') barOpen = !barOpen;
    else if (depth === 0 && !barOpen && ops.includes(ch)) {
      return i;
    }
  }
  return -1;
}
