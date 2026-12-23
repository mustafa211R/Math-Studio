import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check, X } from 'lucide-react';
import { evaluateWorksheet } from '../engine/evaluate';
import {
  MathNode,
  MathSlot,
  ROOT_SLOT_ID,
  TreeCursor,
  cloneMathTree,
  findFirstEmptySlot,
  findSlotEntry,
  insertAtCursor,
  lastSlotEntryOfNode,
  listSlots,
  makeSlotId,
  mathTreeToExpr,
  nextMathId,
  removeNodeById,
  splitPrecedingToken,
  textNodes,
  updateSlot,
  exprToMathTree,
} from '../engine/mathTree';
import { MathTex } from './MathTex';
import { AngleMode, NumberFormat, UnitSystem } from '../types/ide';
import { useI18n } from '../i18n';

export interface PendingTreeInsert {
  nodes: MathNode[];
  nonce: number;
}

interface MathTreeEditorProps {
  topPx: number;
  leftPx: number;
  initialNodes: MathSlot;
  pendingInsert?: PendingTreeInsert | null;
  angleMode: AngleMode;
  precision: number;
  numberFormat: NumberFormat;
  unitSystem: UnitSystem;
  onCommit: (expr: string, nodes: MathSlot) => void;
  onCancel: () => void;
}

const FN_LABELS: Record<string, string> = {
  ln: 'ln',
  log10: 'log₁₀',
  log2: 'log₂',
  sin: 'sin',
  cos: 'cos',
  tan: 'tan',
  asin: 'sin⁻¹',
  acos: 'cos⁻¹',
  atan: 'tan⁻¹',
  det: 'det',
  factor: 'factor',
  expand: 'expand',
};

const OPERATORS = new Set(['+', '-', '−', '=', '≠', '<', '>', '≤', '≥', '×', '·', '÷', '±', '∪', '∩', '∖', '⊆', '∈', '∉', '⇒']);

const getArrayNodeFromSlot = (slot: MathSlot): Extract<MathNode, { type: 'array' }> | null =>
  slot.length === 1 && slot[0].type === 'array'
    ? (slot[0] as Extract<MathNode, { type: 'array' }>)
    : null;

/**
 * Pure React Microsoft Word–style recursive equation editor.
 * Every structure (powers, fractions, roots, integrals, derivatives, logs, matrices)
 * renders visually with live fillable slots and supports infinite nesting — ZERO raw `^` or `/`.
 */
export const MathTreeEditor: React.FC<MathTreeEditorProps> = ({
  topPx,
  leftPx,
  initialNodes,
  pendingInsert,
  angleMode,
  precision,
  numberFormat,
  unitSystem,
  onCommit,
  onCancel,
}) => {
  const { lang } = useI18n();
  const [nodes, setNodes] = useState<MathSlot>(() => cloneMathTree(initialNodes));
  const [cursor, setCursor] = useState<TreeCursor>(() => {
    const cloned = cloneMathTree(initialNodes);
    const firstEmpty = findFirstEmptySlot(cloned);
    if (firstEmpty) return { slotId: firstEmpty, index: 0 };
    return { slotId: ROOT_SLOT_ID, index: cloned.length };
  });

  const nodesRef = useRef<MathSlot>(nodes);
  const cursorRef = useRef<TreeCursor>(cursor);
  nodesRef.current = nodes;
  cursorRef.current = cursor;

  const commitTreeState = useCallback((nextNodes: MathSlot, nextCursor: TreeCursor) => {
    nodesRef.current = nextNodes;
    cursorRef.current = nextCursor;
    setNodes(nextNodes);
    setCursor(nextCursor);
  }, []);

  const hiddenInputRef = useRef<HTMLInputElement>(null);
  const lastInsertNonceRef = useRef<number | null>(null);
  const isComposingRef = useRef(false);

  const focusInput = useCallback(() => {
    requestAnimationFrame(() => {
      hiddenInputRef.current?.focus({ preventScroll: true });
    });
  }, []);

  // Auto-focus immediately on mount
  useEffect(() => {
    focusInput();
  }, [focusInput]);

  // Keep cursor valid if the tree changes externally
  useEffect(() => {
    const entry = findSlotEntry(nodes, cursor.slotId);
    if (!entry) {
      setCursor({ slotId: ROOT_SLOT_ID, index: nodes.length });
    } else if (cursor.index > entry.nodes.length) {
      setCursor({ slotId: entry.slotId, index: entry.nodes.length });
    }
  }, [nodes, cursor.slotId, cursor.index]);

  // NEST incoming symbol clicks (from sidebar or (x) window) RIGHT INSIDE the active cursor slot!
  useEffect(() => {
    if (!pendingInsert || pendingInsert.nonce === lastInsertNonceRef.current) return;
    lastInsertNonceRef.current = pendingInsert.nonce;
    const freshNodes = cloneMathTree(pendingInsert.nodes);
    const prev = nodesRef.current;
    const cur = cursorRef.current;
    const safeEntry = findSlotEntry(prev, cur.slotId);
    const safeCursor = safeEntry
      ? { slotId: safeEntry.slotId, index: Math.min(cur.index, safeEntry.nodes.length) }
      : { slotId: ROOT_SLOT_ID, index: prev.length };
    const res = insertAtCursor(prev, safeCursor, freshNodes);
    commitTreeState(res.nodes, res.cursor);
    focusInput();
  }, [pendingInsert, commitTreeState, focusInput]);

  const builtExpr = useMemo(() => mathTreeToExpr(nodes), [nodes]);

  const previewResult = useMemo(() => {
    if (!builtExpr) return null;
    try {
      const res = evaluateWorksheet(builtExpr, {
        fileId: 'preview',
        filePath: 'preview.ms',
        angleMode,
        precision,
        numberFormat,
        unitSystem,
      }).results[0];
      return res ?? null;
    } catch {
      return null;
    }
  }, [builtExpr, angleMode, precision, numberFormat, unitSystem]);

  const commitCurrent = useCallback(() => {
    if (!builtExpr) return;
    onCommit(builtExpr, cloneMathTree(nodes));
  }, [builtExpr, nodes, onCommit]);

  const insertTextIntoActive = useCallback((rawText: string) => {
    if (!rawText) return;
    let curNodes = nodesRef.current;
    const prevCur = cursorRef.current;
    let curCursor: TreeCursor = findSlotEntry(curNodes, prevCur.slotId)
      ? prevCur
      : { slotId: ROOT_SLOT_ID, index: curNodes.length };

    for (const ch of Array.from(rawText)) {
      // Word-style Linear-to-Professional auto-wrapping shortcuts!
      if (ch === '^') {
        const entry = findSlotEntry(curNodes, curCursor.slotId);
        if (entry) {
          const { before, token } = splitPrecedingToken(entry.nodes, curCursor.index);
          const after = entry.nodes.slice(curCursor.index);
          const powNode: MathNode = {
            id: nextMathId('p'),
            type: 'pow',
            base: token,
            exp: [],
          };
          curNodes = updateSlot(curNodes, curCursor.slotId, () => [...before, powNode, ...after]);
          curCursor = {
            slotId: makeSlotId(powNode.id, token.length > 0 ? 'exp' : 'base'),
            index: 0,
          };
        }
        continue;
      }
      if (ch === '/') {
        const entry = findSlotEntry(curNodes, curCursor.slotId);
        if (entry) {
          const { before, token } = splitPrecedingToken(entry.nodes, curCursor.index);
          const after = entry.nodes.slice(curCursor.index);
          const fracNode: MathNode = {
            id: nextMathId('fr'),
            type: 'frac',
            num: token,
            den: [],
          };
          curNodes = updateSlot(curNodes, curCursor.slotId, () => [...before, fracNode, ...after]);
          curCursor = {
            slotId: makeSlotId(fracNode.id, token.length > 0 ? 'den' : 'num'),
            index: 0,
          };
        }
        continue;
      }
      if (ch === '_') {
        const entry = findSlotEntry(curNodes, curCursor.slotId);
        if (entry) {
          const { before, token } = splitPrecedingToken(entry.nodes, curCursor.index);
          const after = entry.nodes.slice(curCursor.index);
          const subNode: MathNode = {
            id: nextMathId('s'),
            type: 'sub',
            base: token,
            sub: [],
          };
          curNodes = updateSlot(curNodes, curCursor.slotId, () => [...before, subNode, ...after]);
          curCursor = {
            slotId: makeSlotId(subNode.id, token.length > 0 ? 'sub' : 'base'),
            index: 0,
          };
        }
        continue;
      }
      if (ch === '(') {
        const parenNode: MathNode = { id: nextMathId('pr'), type: 'paren', val: [] };
        const res = insertAtCursor(curNodes, curCursor, [parenNode]);
        curNodes = res.nodes;
        curCursor = res.cursor;
        continue;
      }
      if (ch === ')') {
        const entry = findSlotEntry(curNodes, curCursor.slotId);
        if (entry && entry.parentSlotId) {
          curCursor = { slotId: entry.parentSlotId, index: entry.parentNodeIndex + 1 };
          continue;
        }
      }
      const displayCh = ch === '*' ? '×' : ch;
      const res = insertAtCursor(curNodes, curCursor, [{ id: nextMathId('t'), type: 'text', value: displayCh }]);
      curNodes = res.nodes;
      curCursor = res.cursor;
    }

    commitTreeState(curNodes, curCursor);
  }, [commitTreeState]);

  const moveRight = useCallback(() => {
    const entry = findSlotEntry(nodes, cursor.slotId);
    if (!entry) return;
    if (cursor.index < entry.nodes.length) {
      const nextNode = entry.nodes[cursor.index];
      if (nextNode.type !== 'text') {
        const inner = listSlots([nextNode]);
        if (inner.length > 1) {
          setCursor({ slotId: inner[1].slotId, index: 0 });
          return;
        }
      }
      setCursor({ slotId: entry.slotId, index: cursor.index + 1 });
      return;
    }
    // At end of slot: move to next sibling slot of same parent node, or step right after parent node
    const allSlots = listSlots(nodes);
    const curPos = allSlots.findIndex((s) => s.slotId === entry.slotId);
    if (entry.parentNodeId && curPos >= 0 && curPos + 1 < allSlots.length) {
      const nextSlot = allSlots[curPos + 1];
      if (nextSlot.parentNodeId === entry.parentNodeId) {
        setCursor({ slotId: nextSlot.slotId, index: 0 });
        return;
      }
    }
    if (entry.parentSlotId) {
      setCursor({ slotId: entry.parentSlotId, index: entry.parentNodeIndex + 1 });
    }
  }, [nodes, cursor]);

  const moveLeft = useCallback(() => {
    const entry = findSlotEntry(nodes, cursor.slotId);
    if (!entry) return;
    if (cursor.index > 0) {
      const prevNode = entry.nodes[cursor.index - 1];
      if (prevNode.type !== 'text') {
        const lastInner = lastSlotEntryOfNode(prevNode);
        if (lastInner) {
          setCursor({ slotId: lastInner.slotId, index: lastInner.length });
          return;
        }
      }
      setCursor({ slotId: entry.slotId, index: cursor.index - 1 });
      return;
    }
    // At start of slot: move to previous sibling slot of same parent node, or step right before parent node
    const allSlots = listSlots(nodes);
    const curPos = allSlots.findIndex((s) => s.slotId === entry.slotId);
    if (entry.parentNodeId && curPos > 0) {
      const prevSlot = allSlots[curPos - 1];
      if (prevSlot.parentNodeId === entry.parentNodeId) {
        setCursor({ slotId: prevSlot.slotId, index: prevSlot.nodes.length });
        return;
      }
    }
    if (entry.parentSlotId) {
      setCursor({ slotId: entry.parentSlotId, index: entry.parentNodeIndex });
    }
  }, [nodes, cursor]);

  const moveTab = useCallback(
    (dir: 1 | -1) => {
      const allSlots = listSlots(nodes).filter((s) => s.slotId !== ROOT_SLOT_ID || nodes.length === 0);
      if (allSlots.length === 0) return;
      const curIdx = allSlots.findIndex((s) => s.slotId === cursor.slotId);
      const nextIdx = (curIdx + dir + allSlots.length) % allSlots.length;
      const target = allSlots[nextIdx];
      setCursor({ slotId: target.slotId, index: target.nodes.length });
    },
    [nodes, cursor.slotId]
  );

  const handleBackspace = useCallback(() => {
    const prev = nodesRef.current;
    const cur = cursorRef.current;
    const entry = findSlotEntry(prev, cur.slotId);
    if (!entry) return;
    if (cur.index > 0) {
      const prevNode = entry.nodes[cur.index - 1];
      if (prevNode.type !== 'text') {
        // If structured node has content, step inside it cleanly (like Word!)
        const lastInner = lastSlotEntryOfNode(prevNode);
        const hasAnyContent = listSlots([prevNode]).slice(1).some((s) => s.nodes.length > 0);
        if (hasAnyContent && lastInner) {
          setCursor({ slotId: lastInner.slotId, index: lastInner.length });
          return;
        }
        // Otherwise delete the empty structure node
        const next = updateSlot(prev, entry.slotId, (slot) => [
          ...slot.slice(0, cur.index - 1),
          ...slot.slice(cur.index),
        ]);
        commitTreeState(next, { slotId: entry.slotId, index: cur.index - 1 });
        return;
      }
      const next = updateSlot(prev, entry.slotId, (slot) => [
        ...slot.slice(0, cur.index - 1),
        ...slot.slice(cur.index),
      ]);
      commitTreeState(next, { slotId: entry.slotId, index: cur.index - 1 });
      return;
    }
    // At start of a nested empty slot: remove the parent structure node
    if (entry.parentNodeId && entry.parentSlotId) {
      const parentEmpty = listSlots(prev)
        .filter((s) => s.parentNodeId === entry.parentNodeId)
        .every((s) => s.nodes.length === 0);
      if (parentEmpty) {
        const next = removeNodeById(prev, entry.parentNodeId);
        commitTreeState(next, { slotId: entry.parentSlotId, index: entry.parentNodeIndex });
        return;
      }
      setCursor({ slotId: entry.parentSlotId, index: entry.parentNodeIndex });
    }
  }, [commitTreeState]);

  const handleDelete = useCallback(() => {
    setNodes((prev) => {
      const entry = findSlotEntry(prev, cursor.slotId);
      if (!entry || cursor.index >= entry.nodes.length) return prev;
      return updateSlot(prev, entry.slotId, (slot) => [
        ...slot.slice(0, cursor.index),
        ...slot.slice(cursor.index + 1),
      ]);
    });
  }, [cursor]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (isComposingRef.current) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      onCancel();
      return;
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      e.stopPropagation();
      if (e.ctrlKey || e.metaKey) {
        commitCurrent();
        return;
      }
      // Jump straight into any remaining empty box first; otherwise commit!
      const nextEmpty = findFirstEmptySlot(nodes);
      if (nextEmpty && nextEmpty !== cursor.slotId) {
        setCursor({ slotId: nextEmpty, index: 0 });
        return;
      }
      if (nextEmpty && findSlotEntry(nodes, nextEmpty)?.nodes.length === 0) {
        const allEmpty = listSlots(nodes).filter((s) => s.slotId !== ROOT_SLOT_ID && s.nodes.length === 0);
        if (allEmpty.length > 1) {
          const curIdx = allEmpty.findIndex((s) => s.slotId === nextEmpty);
          setCursor({ slotId: allEmpty[(curIdx + 1) % allEmpty.length].slotId, index: 0 });
          return;
        }
      }
      commitCurrent();
      return;
    }
    if (e.key === 'Tab') {
      e.preventDefault();
      e.stopPropagation();
      moveTab(e.shiftKey ? -1 : 1);
      return;
    }
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      e.stopPropagation();
      moveRight();
      return;
    }
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      e.stopPropagation();
      moveLeft();
      return;
    }
    if (e.key === 'Backspace') {
      e.preventDefault();
      e.stopPropagation();
      handleBackspace();
      return;
    }
    if (e.key === 'Delete') {
      e.preventDefault();
      e.stopPropagation();
      handleDelete();
      return;
    }
    if (e.key === 'Home') {
      e.preventDefault();
      e.stopPropagation();
      setCursor((c) => ({ slotId: c.slotId, index: 0 }));
      return;
    }
    if (e.key === 'End') {
      e.preventDefault();
      e.stopPropagation();
      const entry = findSlotEntry(nodes, cursor.slotId);
      setCursor((c) => ({ slotId: c.slotId, index: entry ? entry.nodes.length : 0 }));
      return;
    }
  };

  const handleSlotClick = (slotId: string, index: number, e: React.MouseEvent) => {
    e.stopPropagation();
    e.preventDefault();
    setCursor({ slotId, index });
    focusInput();
  };

  const renderSlot = (slotId: string, slot: MathSlot, opts?: { small?: boolean; root?: boolean }) => {
    const isActiveSlot = cursor.slotId === slotId;
    const isEmpty = slot.length === 0;
    const isSmall = Boolean(opts?.small);

    return (
      <span
        data-slot-id={slotId}
        onMouseDown={(e) => handleSlotClick(slotId, slot.length, e)}
        className={`math-tree-slot ${isEmpty ? 'is-empty' : ''} ${isActiveSlot ? 'is-active' : ''} ${
          isSmall ? 'is-small' : ''
        } ${opts?.root ? 'is-root' : ''}`}
      >
        {isEmpty && isActiveSlot && <span className="math-tree-caret" />}
        {isEmpty && !isActiveSlot && <span className="math-tree-placeholder" />}
        {slot.map((node, idx) => (
          <React.Fragment key={node.id}>
            {isActiveSlot && cursor.index === idx && <span className="math-tree-caret" />}
            <span
              className="math-tree-node-wrap"
              onMouseDown={(e) => {
                // Place caret before/after the clicked text character
                const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
                const after = e.clientX > rect.left + rect.width / 2;
                if (node.type === 'text') {
                  handleSlotClick(slotId, after ? idx + 1 : idx, e);
                }
              }}
            >
              {renderNode(node)}
            </span>
          </React.Fragment>
        ))}
        {!isEmpty && isActiveSlot && cursor.index === slot.length && <span className="math-tree-caret" />}
      </span>
    );
  };

  const renderNode = (node: MathNode): React.ReactNode => {
    switch (node.type) {
      case 'text': {
        const v = node.value;
        if (v === ' ') return <span className="inline-block w-[0.28em]">&nbsp;</span>;
        if (OPERATORS.has(v)) return <span className="math-tree-op">{v}</span>;
        if (/^[A-Za-zπθαβγΔλμσφω]$/.test(v)) return <span className="math-tree-var">{v}</span>;
        return <span className="math-tree-num">{v}</span>;
      }
      case 'pow':
        return (
          <span className="math-tree-pow">
            <span className="math-tree-pow-base">{renderSlot(makeSlotId(node.id, 'base'), node.base)}</span>
            <span className="math-tree-pow-exp">{renderSlot(makeSlotId(node.id, 'exp'), node.exp, { small: true })}</span>
          </span>
        );
      case 'sub':
        return (
          <span className="math-tree-sub">
            <span>{renderSlot(makeSlotId(node.id, 'base'), node.base)}</span>
            <span className="math-tree-sub-idx">{renderSlot(makeSlotId(node.id, 'sub'), node.sub, { small: true })}</span>
          </span>
        );
      case 'frac':
        return (
          <span className="math-tree-frac">
            <span className="math-tree-frac-num">{renderSlot(makeSlotId(node.id, 'num'), node.num)}</span>
            <span className="math-tree-frac-bar" />
            <span className="math-tree-frac-den">{renderSlot(makeSlotId(node.id, 'den'), node.den)}</span>
          </span>
        );
      case 'sqrt':
        return (
          <span className="math-tree-sqrt">
            <span className="math-tree-sqrt-sign" aria-hidden="true">
              √
            </span>
            <span className="math-tree-sqrt-body">{renderSlot(makeSlotId(node.id, 'rad'), node.rad)}</span>
          </span>
        );
      case 'nroot':
        return (
          <span className="math-tree-sqrt">
            <span className="math-tree-nroot-idx">{renderSlot(makeSlotId(node.id, 'n'), node.n, { small: true })}</span>
            <span className="math-tree-sqrt-sign" aria-hidden="true">
              √
            </span>
            <span className="math-tree-sqrt-body">{renderSlot(makeSlotId(node.id, 'rad'), node.rad)}</span>
          </span>
        );
      case 'abs':
        return (
          <span className="math-tree-delim">
            <span className="math-tree-bar">|</span>
            {renderSlot(makeSlotId(node.id, 'val'), node.val)}
            <span className="math-tree-bar">|</span>
          </span>
        );
      case 'paren':
        return (
          <span className="math-tree-delim">
            <span className="math-tree-paren">(</span>
            {renderSlot(makeSlotId(node.id, 'val'), node.val)}
            <span className="math-tree-paren">)</span>
          </span>
        );
      case 'fact':
        return (
          <span className="math-tree-delim">
            {renderSlot(makeSlotId(node.id, 'val'), node.val)}
            <span className="math-tree-num font-semibold ml-0.5">!</span>
          </span>
        );
      case 'fn':
        return (
          <span className="math-tree-delim">
            <span className="math-tree-fn-name">{FN_LABELS[node.name] ?? node.name}</span>
            <span className="math-tree-paren">(</span>
            {renderSlot(makeSlotId(node.id, 'arg'), node.arg)}
            <span className="math-tree-paren">)</span>
          </span>
        );
      case 'logb':
        return (
          <span className="math-tree-delim">
            <span className="math-tree-fn-name">log</span>
            <span className="math-tree-sub-idx mt-2">{renderSlot(makeSlotId(node.id, 'base'), node.base, { small: true })}</span>
            <span className="math-tree-paren">(</span>
            {renderSlot(makeSlotId(node.id, 'arg'), node.arg)}
            <span className="math-tree-paren">)</span>
          </span>
        );
      case 'diff':
        return (
          <span className="math-tree-delim gap-1">
            <span className="math-tree-frac">
              <span className="math-tree-frac-num text-[12px]">
                {node.order === 2 ? (
                  <>
                    d<sup className="text-[9px]">2</sup>
                  </>
                ) : (
                  'd'
                )}
              </span>
              <span className="math-tree-frac-bar" />
              <span className="math-tree-frac-den text-[12px]">
                d{renderSlot(makeSlotId(node.id, 'v'), node.v, { small: true })}
                {node.order === 2 && <sup className="text-[9px]">2</sup>}
              </span>
            </span>
            <span className="math-tree-paren">(</span>
            {renderSlot(makeSlotId(node.id, 'expr'), node.expr)}
            <span className="math-tree-paren">)</span>
          </span>
        );
      case 'int':
        return (
          <span className="math-tree-delim gap-1">
            <span className="inline-flex items-center">
              <span className="text-[30px] leading-none font-serif" style={{ color: 'var(--ide-text-bright)' }}>
                ∫
              </span>
              {node.definite && (
                <span className="inline-flex flex-col justify-between gap-1 -ml-0.5 mr-0.5">
                  {renderSlot(makeSlotId(node.id, 'hi'), node.hi, { small: true })}
                  {renderSlot(makeSlotId(node.id, 'lo'), node.lo, { small: true })}
                </span>
              )}
            </span>
            {renderSlot(makeSlotId(node.id, 'expr'), node.expr)}
            <span className="math-tree-var ml-0.5">d</span>
            {renderSlot(makeSlotId(node.id, 'v'), node.v, { small: true })}
          </span>
        );
      case 'lim':
        return (
          <span className="math-tree-delim gap-1.5">
            <span className="inline-flex flex-col items-center">
              <span className="math-tree-fn-name text-[15px]">lim</span>
              <span className="inline-flex items-center gap-0.5 text-[11px]">
                {renderSlot(makeSlotId(node.id, 'v'), node.v, { small: true })}
                <span>→</span>
                {renderSlot(makeSlotId(node.id, 'to'), node.to, { small: true })}
              </span>
            </span>
            {renderSlot(makeSlotId(node.id, 'expr'), node.expr)}
          </span>
        );
      case 'bigop':
        return (
          <span className="math-tree-delim gap-1.5">
            <span className="inline-flex flex-col items-center">
              {renderSlot(makeSlotId(node.id, 'hi'), node.hi, { small: true })}
              <span className="text-[24px] leading-none font-serif" style={{ color: 'var(--ide-text-bright)' }}>
                {node.op === 'sum' ? '∑' : '∏'}
              </span>
              <span className="inline-flex items-center gap-0.5 text-[11px]">
                {renderSlot(makeSlotId(node.id, 'v'), node.v, { small: true })}
                <span>=</span>
                {renderSlot(makeSlotId(node.id, 'lo'), node.lo, { small: true })}
              </span>
            </span>
            {renderSlot(makeSlotId(node.id, 'expr'), node.expr)}
          </span>
        );
      case 'binom':
        return (
          <span className="math-tree-delim">
            <span className="math-tree-paren is-tall">(</span>
            <span className="inline-flex flex-col items-center gap-1 px-0.5">
              {renderSlot(makeSlotId(node.id, 'n'), node.n, { small: true })}
              {renderSlot(makeSlotId(node.id, 'r'), node.r, { small: true })}
            </span>
            <span className="math-tree-paren is-tall">)</span>
          </span>
        );
      case 'matrix':
        return (
          <span className="math-tree-matrix">
            <span className="math-tree-bracket" style={{ fontSize: `${Math.max(42, node.rows * 20)}px` }}>[</span>
            <span
              className="grid gap-1 px-1"
              style={{ gridTemplateColumns: `repeat(${node.cols}, minmax(26px, auto))` }}
            >
              {node.cells.map((cell, i) => (
                <span key={`${node.id}-c${i}`} className="flex justify-center">
                  {renderSlot(makeSlotId(node.id, `c${i}`), cell, { small: true })}
                </span>
              ))}
            </span>
            <span className="math-tree-bracket" style={{ fontSize: `${Math.max(42, node.rows * 20)}px` }}>]</span>
          </span>
        );
      case 'array': {
        const rowNodes = node.items.map(getArrayNodeFromSlot);
        const validRows = rowNodes.filter(
          (row): row is Extract<MathNode, { type: 'array' }> => row !== null,
        );
        const isTwoDimensional = rowNodes.length > 0
          && validRows.length === rowNodes.length
          && validRows.every((row) => row.items.every((cell) => !getArrayNodeFromSlot(cell)));

        if (isTwoDimensional) {
          const maxColumns = Math.max(1, ...validRows.map((row) => row.items.length));
          return (
            <span className="math-tree-array math-tree-array-2d">
              <span className="math-tree-bracket" style={{ fontSize: `${Math.max(42, validRows.length * 20)}px` }}>[</span>
              <span className="math-tree-array-rows">
                {validRows.map((row) => (
                  <span
                    key={row.id}
                    className="math-tree-array-row"
                    style={{ gridTemplateColumns: `repeat(${maxColumns}, minmax(26px, auto))` }}
                    data-row-length={row.items.length}
                  >
                    {row.items.map((cell, colIndex) => (
                      <span key={`${row.id}-i${colIndex}`} className="math-tree-array-cell">
                        {renderSlot(makeSlotId(row.id, `i${colIndex}`), cell, { small: true })}
                      </span>
                    ))}
                  </span>
                ))}
              </span>
              <span className="math-tree-bracket" style={{ fontSize: `${Math.max(42, validRows.length * 20)}px` }}>]</span>
            </span>
          );
        }

        const isNested = rowNodes.some(Boolean);
        return (
          <span className={`math-tree-array ${isNested ? 'math-tree-array-nested' : 'math-tree-array-vector'}`}>
            <span className="math-tree-bracket" style={{ fontSize: `${Math.max(42, node.items.length * 20)}px` }}>[</span>
            <span className={isNested ? 'math-tree-array-slices' : 'math-tree-array-items'}>
              {node.items.map((item, index) => (
                <React.Fragment key={`${node.id}-i${index}`}>
                  <span className="math-tree-array-item">
                    {renderSlot(makeSlotId(node.id, `i${index}`), item)}
                  </span>
                  {index < node.items.length - 1 && (
                    <span className="math-tree-array-separator">,</span>
                  )}
                </React.Fragment>
              ))}
            </span>
            <span className="math-tree-bracket" style={{ fontSize: `${Math.max(42, node.items.length * 20)}px` }}>]</span>
          </span>
        );
      }
    }
  };

  return (
    <div
      className="pointer-events-auto absolute z-30 flex items-center flex-wrap gap-2.5 px-3 py-1.5 rounded-[7px] border shadow-2xl math-ltr"
      style={{
        top: `${Math.max(4, topPx - 6)}px`,
        left: `${leftPx}px`,
        maxWidth: `calc(100% - ${leftPx + 12}px)`,
        backgroundColor: 'var(--ide-bg-editor)',
        borderColor: 'var(--ide-border-focus)',
        boxShadow: '0 8px 28px rgba(0, 0, 0, 0.45)',
      }}
      onMouseDown={(e) => {
        e.stopPropagation();
        focusInput();
      }}
    >
      {/* Hidden input handles native English/Arabic IME typing, paste, and all keyboard navigation */}
      <input
        ref={hiddenInputRef}
        type="text"
        aria-label={lang === 'ar' ? 'محرر المعادلة' : 'Equation editor'}
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="off"
        spellCheck={false}
        className="absolute opacity-0 pointer-events-none w-px h-px -left-[9999px]"
        onKeyDown={handleKeyDown}
        onCompositionStart={() => {
          isComposingRef.current = true;
        }}
        onCompositionEnd={(e) => {
          isComposingRef.current = false;
          const val = e.currentTarget.value;
          e.currentTarget.value = '';
          if (val) insertTextIntoActive(val);
        }}
        onChange={(e) => {
          if (isComposingRef.current) return;
          const val = e.target.value;
          e.target.value = '';
          if (val) insertTextIntoActive(val);
        }}
        onPaste={(e) => {
          e.preventDefault();
          const pasted = e.clipboardData.getData('text/plain');
          if (!pasted) return;
          const parsed = exprToMathTree(pasted);
          const prev = nodesRef.current;
          const cur = cursorRef.current;
          const safeEntry = findSlotEntry(prev, cur.slotId);
          const safeCursor = safeEntry ? cur : { slotId: ROOT_SLOT_ID, index: prev.length };
          const res = insertAtCursor(prev, safeCursor, parsed);
          commitTreeState(res.nodes, res.cursor);
        }}
      />

      {/* Live recursive Word-style math tree */}
      <div className="inline-flex items-center min-h-[34px] py-0.5 cursor-text">
        {renderSlot(ROOT_SLOT_ID, nodes, { root: true })}
      </div>

      {/* Live evaluated result preview */}
      {previewResult && (previewResult.latex || previewResult.text) && (
        <div
          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[4px] border text-[13px]"
          style={{
            backgroundColor: 'var(--ide-surface-elevated)',
            borderColor: 'var(--ide-border-subtle)',
            color: previewResult.status === 'error' ? 'var(--ide-danger)' : previewResult.status === 'unresolved' ? 'var(--ide-warning)' : 'var(--ide-inline-result)',
          }}
        >
          <span className="opacity-70 text-[11px]">{previewResult.status === 'unresolved' ? 'Residual' : '='}</span>
          {previewResult.latex ? (
            <MathTex latex={previewResult.latex} />
          ) : (
            <span className="font-mono-code text-[12px]">{previewResult.text}</span>
          )}
        </div>
      )}

      {/* Compact Enter / Cancel controls */}
      <div className="inline-flex items-center gap-1 ms-0.5">
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={commitCurrent}
          disabled={!builtExpr}
          title={lang === 'ar' ? 'تأكيد المعادلة (Enter)' : 'Finalize equation (Enter)'}
          className="w-6 h-6 inline-flex items-center justify-center rounded-[4px] cursor-pointer disabled:opacity-35 transition-colors"
          style={{
            backgroundColor: builtExpr ? 'var(--ide-accent)' : 'var(--ide-bg-hover)',
            color: '#ffffff',
          }}
        >
          <Check size={13} />
        </button>
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={onCancel}
          title={lang === 'ar' ? 'إلغاء (Esc)' : 'Cancel (Esc)'}
          className="w-6 h-6 inline-flex items-center justify-center rounded-[4px] cursor-pointer hover:bg-white/10"
          style={{ color: 'var(--ide-text-muted)' }}
        >
          <X size={13} />
        </button>
      </div>
    </div>
  );
};
