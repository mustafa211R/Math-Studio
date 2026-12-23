import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, X, ArrowRight } from 'lucide-react';
import { evaluateWorksheet } from '../engine/evaluate';
import { MathTex } from './MathTex';
import { AngleMode, NumberFormat, UnitSystem } from '../types/ide';
import { useI18n } from '../i18n';

export type EquationTemplateId =
  | 'pow2'
  | 'pow3'
  | 'pow'
  | 'pow_neg1'
  | 'sub'
  | 'sqrt'
  | 'cbrt'
  | 'nroot'
  | 'exp'
  | 'pow10'
  | 'pow2base'
  | 'abs'
  | 'factorial'
  | 'frac'
  | 'frac_sum'
  | 'complex'
  | 'binom'
  | 'diff1'
  | 'diff2'
  | 'int_indef'
  | 'int_def'
  | 'lim'
  | 'sum'
  | 'prod'
  | 'fn_def'
  | 'ln'
  | 'log10'
  | 'log2'
  | 'logb'
  | 'sin'
  | 'cos'
  | 'tan'
  | 'asin'
  | 'acos'
  | 'atan'
  | 'mat2'
  | 'mat3'
  | 'det'
  | 'plain';

export interface TemplateSpec {
  id: EquationTemplateId;
  fields: string[];
  defaults: Record<string, string>;
  labelEn: string;
  labelAr: string;
}

export const TEMPLATE_SPECS: Record<EquationTemplateId, TemplateSpec> = {
  pow2: { id: 'pow2', fields: ['base', 'exp'], defaults: { base: '', exp: '2' }, labelEn: 'Power / Square', labelAr: 'التربيع / الأس' },
  pow3: { id: 'pow3', fields: ['base', 'exp'], defaults: { base: '', exp: '3' }, labelEn: 'Cube', labelAr: 'التكعيب' },
  pow: { id: 'pow', fields: ['base', 'exp'], defaults: { base: '', exp: '' }, labelEn: 'Power (Base & Exponent)', labelAr: 'الأس (الأساس والأس)' },
  pow_neg1: { id: 'pow_neg1', fields: ['base', 'exp'], defaults: { base: '', exp: '-1' }, labelEn: 'Reciprocal', labelAr: 'المقلوب' },
  sub: { id: 'sub', fields: ['base', 'sub'], defaults: { base: '', sub: '' }, labelEn: 'Subscript', labelAr: 'دليل سفلي' },
  sqrt: { id: 'sqrt', fields: ['rad'], defaults: { rad: '' }, labelEn: 'Square Root', labelAr: 'جذر تربيعي' },
  cbrt: { id: 'cbrt', fields: ['rad'], defaults: { rad: '' }, labelEn: 'Cube Root', labelAr: 'جذر تكعيبي' },
  nroot: { id: 'nroot', fields: ['n', 'rad'], defaults: { n: '', rad: '' }, labelEn: 'Nth Root', labelAr: 'جذر نوني' },
  exp: { id: 'exp', fields: ['exp'], defaults: { exp: '' }, labelEn: 'Exponential', labelAr: 'الأس الطبيعي' },
  pow10: { id: 'pow10', fields: ['exp'], defaults: { exp: '' }, labelEn: 'Power of 10', labelAr: 'أس العشرة' },
  pow2base: { id: 'pow2base', fields: ['exp'], defaults: { exp: '' }, labelEn: 'Power of 2', labelAr: 'أس الاثنين' },
  abs: { id: 'abs', fields: ['val'], defaults: { val: '' }, labelEn: 'Absolute Value', labelAr: 'القيمة المطلقة' },
  factorial: { id: 'factorial', fields: ['n'], defaults: { n: '' }, labelEn: 'Factorial', labelAr: 'المضروب' },
  frac: { id: 'frac', fields: ['num', 'den'], defaults: { num: '', den: '' }, labelEn: 'Fraction', labelAr: 'كسر (بسط فوق مقام)' },
  frac_sum: { id: 'frac_sum', fields: ['a', 'b', 'c'], defaults: { a: '', b: '', c: '' }, labelEn: 'Sum Fraction', labelAr: 'كسر مركّب' },
  complex: { id: 'complex', fields: ['re', 'im'], defaults: { re: '', im: '' }, labelEn: 'Complex Number', labelAr: 'عدد مركب' },
  binom: { id: 'binom', fields: ['n', 'r'], defaults: { n: '', r: '' }, labelEn: 'Combinations', labelAr: 'التوافيق' },
  diff1: { id: 'diff1', fields: ['var', 'expr'], defaults: { var: 'x', expr: '' }, labelEn: 'First Derivative', labelAr: 'المشتقة الأولى' },
  diff2: { id: 'diff2', fields: ['var', 'expr'], defaults: { var: 'x', expr: '' }, labelEn: 'Second Derivative', labelAr: 'المشتقة الثانية' },
  int_indef: { id: 'int_indef', fields: ['expr', 'var'], defaults: { expr: '', var: 'x' }, labelEn: 'Indefinite Integral', labelAr: 'تكامل غير محدد' },
  int_def: { id: 'int_def', fields: ['lo', 'hi', 'expr', 'var'], defaults: { lo: '', hi: '', expr: '', var: 'x' }, labelEn: 'Definite Integral', labelAr: 'تكامل محدد' },
  lim: { id: 'lim', fields: ['var', 'to', 'expr'], defaults: { var: 'x', to: '', expr: '' }, labelEn: 'Limit', labelAr: 'النهاية' },
  sum: { id: 'sum', fields: ['var', 'lo', 'hi', 'expr'], defaults: { var: 'k', lo: '1', hi: '', expr: '' }, labelEn: 'Summation', labelAr: 'المجموع' },
  prod: { id: 'prod', fields: ['var', 'lo', 'hi', 'expr'], defaults: { var: 'k', lo: '1', hi: '', expr: '' }, labelEn: 'Product', labelAr: 'الجداء' },
  fn_def: { id: 'fn_def', fields: ['name', 'var', 'expr'], defaults: { name: 'f', var: 'x', expr: '' }, labelEn: 'Function', labelAr: 'دالة رياضية' },
  ln: { id: 'ln', fields: ['arg'], defaults: { arg: '' }, labelEn: 'Natural Log', labelAr: 'اللوغاريتم الطبيعي' },
  log10: { id: 'log10', fields: ['arg'], defaults: { arg: '' }, labelEn: 'Base-10 Log', labelAr: 'اللوغاريتم العشري' },
  log2: { id: 'log2', fields: ['arg'], defaults: { arg: '' }, labelEn: 'Base-2 Log', labelAr: 'اللوغاريتم الثنائي' },
  logb: { id: 'logb', fields: ['base', 'arg'], defaults: { base: '', arg: '' }, labelEn: 'Custom Base Log', labelAr: 'لوغاريتم بأساس مخصص' },
  sin: { id: 'sin', fields: ['arg'], defaults: { arg: '' }, labelEn: 'Sine', labelAr: 'جيب الزاوية' },
  cos: { id: 'cos', fields: ['arg'], defaults: { arg: '' }, labelEn: 'Cosine', labelAr: 'جيب التمام' },
  tan: { id: 'tan', fields: ['arg'], defaults: { arg: '' }, labelEn: 'Tangent', labelAr: 'الظل' },
  asin: { id: 'asin', fields: ['arg'], defaults: { arg: '' }, labelEn: 'Arcsine', labelAr: 'معكوس الجيب' },
  acos: { id: 'acos', fields: ['arg'], defaults: { arg: '' }, labelEn: 'Arccosine', labelAr: 'معكوس جيب التمام' },
  atan: { id: 'atan', fields: ['arg'], defaults: { arg: '' }, labelEn: 'Arctangent', labelAr: 'معكوس الظل' },
  mat2: { id: 'mat2', fields: ['m00', 'm01', 'm10', 'm11'], defaults: { m00: '', m01: '', m10: '', m11: '' }, labelEn: '2×2 Matrix', labelAr: 'مصفوفة 2×2' },
  mat3: {
    id: 'mat3',
    fields: ['m00', 'm01', 'm02', 'm10', 'm11', 'm12', 'm20', 'm21', 'm22'],
    defaults: { m00: '', m01: '', m02: '', m10: '', m11: '', m12: '', m20: '', m21: '', m22: '' },
    labelEn: '3×3 Matrix',
    labelAr: 'مصفوفة 3×3',
  },
  det: { id: 'det', fields: ['arg'], defaults: { arg: '' }, labelEn: 'Determinant', labelAr: 'المحدد' },
  plain: { id: 'plain', fields: ['expr'], defaults: { expr: '' }, labelEn: 'Equation', labelAr: 'معادلة' },
};

/** Map a clicked symbol (from sidebar or (x) window) to its clean fillable-box template. */
export function matchSymbolToTemplate(text: string, latexTemplate?: string): {
  templateId: EquationTemplateId;
  initialValues: Record<string, string>;
} | null {
  const lt = (latexTemplate ?? '').trim();
  const tx = text.trim();

  if (lt === '\\placeholder{}^{\\placeholder{2}}' || tx === 'x^2') {
    return { templateId: 'pow2', initialValues: { base: '', exp: '2' } };
  }
  if (lt === '\\placeholder{}^{\\placeholder{3}}') {
    return { templateId: 'pow3', initialValues: { base: '', exp: '3' } };
  }
  if (lt === '\\placeholder{}^{\\placeholder{}}' || tx === 'x^3') {
    return { templateId: 'pow', initialValues: { base: '', exp: '' } };
  }
  if (lt === '\\placeholder{}^{\\placeholder{-1}}' || tx === 'x^-1') {
    return { templateId: 'pow_neg1', initialValues: { base: '', exp: '-1' } };
  }
  if (lt === '\\placeholder{}_{\\placeholder{}}' || tx === 'x_1') {
    return { templateId: 'sub', initialValues: { base: '', sub: '' } };
  }
  if (lt === '\\sqrt{\\placeholder{}}') {
    return { templateId: 'sqrt', initialValues: { rad: '' } };
  }
  if (lt === '\\sqrt[\\placeholder{3}]{\\placeholder{}}') {
    return { templateId: 'cbrt', initialValues: { rad: '' } };
  }
  if (lt === '\\sqrt[\\placeholder{}]{\\placeholder{}}') {
    return { templateId: 'nroot', initialValues: { n: '', rad: '' } };
  }
  if (lt === 'e^{\\placeholder{}}') return { templateId: 'exp', initialValues: { exp: '' } };
  if (lt === '10^{\\placeholder{}}') return { templateId: 'pow10', initialValues: { exp: '' } };
  if (lt === '2^{\\placeholder{}}') return { templateId: 'pow2base', initialValues: { exp: '' } };
  if (lt === '\\left|\\placeholder{}\\right|') return { templateId: 'abs', initialValues: { val: '' } };
  if (lt === '\\placeholder{}!') return { templateId: 'factorial', initialValues: { n: '' } };
  if (lt === '\\frac{\\placeholder{}}{\\placeholder{}}' || tx === '(1)/(2)') {
    return { templateId: 'frac', initialValues: { num: '', den: '' } };
  }
  if (lt === '\\frac{\\placeholder{} + \\placeholder{}}{\\placeholder{}}') {
    return { templateId: 'frac_sum', initialValues: { a: '', b: '', c: '' } };
  }
  if (lt === '\\placeholder{} + \\placeholder{}i') {
    return { templateId: 'complex', initialValues: { re: '', im: '' } };
  }
  if (lt === '\\binom{\\placeholder{}}{\\placeholder{}}') {
    return { templateId: 'binom', initialValues: { n: '', r: '' } };
  }
  if (lt.startsWith('\\frac{d}{d\\placeholder{x}}')) {
    return { templateId: 'diff1', initialValues: { var: 'x', expr: '' } };
  }
  if (lt.startsWith('\\frac{d^{2}}{d\\placeholder{x}^{2}}')) {
    return { templateId: 'diff2', initialValues: { var: 'x', expr: '' } };
  }
  if (lt === '\\int \\placeholder{}\\,d\\placeholder{x}') {
    return { templateId: 'int_indef', initialValues: { expr: '', var: 'x' } };
  }
  if (lt.startsWith('\\int_{\\placeholder{}}^{\\placeholder{}}')) {
    return { templateId: 'int_def', initialValues: { lo: '', hi: '', expr: '', var: 'x' } };
  }
  if (lt.startsWith('\\lim_')) {
    return { templateId: 'lim', initialValues: { var: 'x', to: '', expr: '' } };
  }
  if (lt.startsWith('\\sum_')) {
    return { templateId: 'sum', initialValues: { var: 'k', lo: '1', hi: '', expr: '' } };
  }
  if (lt.startsWith('\\prod_')) {
    return { templateId: 'prod', initialValues: { var: 'k', lo: '1', hi: '', expr: '' } };
  }
  if (lt.startsWith('f\\left(\\placeholder{x}\\right)')) {
    return { templateId: 'fn_def', initialValues: { name: 'f', var: 'x', expr: '' } };
  }
  if (lt === '\\ln\\left(\\placeholder{}\\right)') return { templateId: 'ln', initialValues: { arg: '' } };
  if (lt === '\\log_{10}\\left(\\placeholder{}\\right)') return { templateId: 'log10', initialValues: { arg: '' } };
  if (lt === '\\log_{2}\\left(\\placeholder{}\\right)') return { templateId: 'log2', initialValues: { arg: '' } };
  if (lt === '\\log_{\\placeholder{}}\\left(\\placeholder{}\\right)') {
    return { templateId: 'logb', initialValues: { base: '', arg: '' } };
  }
  if (lt === '\\sin\\left(\\placeholder{}\\right)') return { templateId: 'sin', initialValues: { arg: '' } };
  if (lt === '\\cos\\left(\\placeholder{}\\right)') return { templateId: 'cos', initialValues: { arg: '' } };
  if (lt === '\\tan\\left(\\placeholder{}\\right)') return { templateId: 'tan', initialValues: { arg: '' } };
  if (lt === '\\arcsin\\left(\\placeholder{}\\right)') return { templateId: 'asin', initialValues: { arg: '' } };
  if (lt === '\\arccos\\left(\\placeholder{}\\right)') return { templateId: 'acos', initialValues: { arg: '' } };
  if (lt === '\\arctan\\left(\\placeholder{}\\right)') return { templateId: 'atan', initialValues: { arg: '' } };
  if (lt.includes('\\begin{bmatrix}')) {
    const rows = (lt.match(/\\\\/g) ?? []).length + 1;
    if (rows >= 3) {
      return {
        templateId: 'mat3',
        initialValues: { m00: '', m01: '', m02: '', m10: '', m11: '', m12: '', m20: '', m21: '', m22: '' },
      };
    }
    return { templateId: 'mat2', initialValues: { m00: '', m01: '', m10: '', m11: '' } };
  }
  if (lt === '\\det\\left(\\placeholder{}\\right)') return { templateId: 'det', initialValues: { arg: '' } };

  return null;
}

/**
 * Reverse-parse an existing line from the editor into a fillable-box template
 * so clicking any inserted equation opens its exact editable boxes (just like Word).
 */
export function parseExpressionToTemplate(raw: string): {
  templateId: EquationTemplateId;
  initialValues: Record<string, string>;
} {
  const s = raw.trim();
  if (!s) return { templateId: 'plain', initialValues: { expr: '' } };

  // Unwrap simple outer assignment ONLY for f(x) = ...
  const fnM = s.match(/^([A-Za-z_]\w*)\s*\(\s*([A-Za-z_]\w*)\s*\)\s*=\s*(.+)$/);
  if (fnM) {
    return { templateId: 'fn_def', initialValues: { name: fnM[1], var: fnM[2], expr: fnM[3].trim() } };
  }

  // Definite / indefinite integral
  const intDef = s.match(/^integrate\(\s*([\s\S]+?)\s*,\s*([A-Za-z\u0600-\u06FF]+)\s*,\s*([^,]+)\s*,\s*([^)]+)\s*\)$/);
  if (intDef) {
    return {
      templateId: 'int_def',
      initialValues: { expr: intDef[1].trim(), var: intDef[2].trim(), lo: intDef[3].trim(), hi: intDef[4].trim() },
    };
  }
  const intIndef = s.match(/^integrate\(\s*([\s\S]+?)\s*,\s*([A-Za-z\u0600-\u06FF]+)\s*\)$/);
  if (intIndef) {
    return { templateId: 'int_indef', initialValues: { expr: intIndef[1].trim(), var: intIndef[2].trim() } };
  }

  // Derivative
  const diff2 = s.match(/^diff\(\s*([\s\S]+?)\s*,\s*([A-Za-z\u0600-\u06FF]+)\s*,\s*2\s*\)$/);
  if (diff2) {
    return { templateId: 'diff2', initialValues: { expr: diff2[1].trim(), var: diff2[2].trim() } };
  }
  const diff1 = s.match(/^diff\(\s*([\s\S]+?)\s*,\s*([A-Za-z\u0600-\u06FF]+)\s*\)$/);
  if (diff1) {
    return { templateId: 'diff1', initialValues: { expr: diff1[1].trim(), var: diff1[2].trim() } };
  }

  // Limit
  const limM = s.match(/^lim\(\s*([\s\S]+?)\s*,\s*([A-Za-z\u0600-\u06FF]+)\s*,\s*([^)]+)\s*\)$/);
  if (limM) {
    return { templateId: 'lim', initialValues: { expr: limM[1].trim(), var: limM[2].trim(), to: limM[3].trim() } };
  }

  // Sum & Prod
  const sumM = s.match(/^(sum|prod)\(\s*([\s\S]+?)\s*,\s*([A-Za-z\u0600-\u06FF]+)\s*,\s*([^,]+)\s*,\s*([^)]+)\s*\)$/);
  if (sumM) {
    return {
      templateId: sumM[1] === 'prod' ? 'prod' : 'sum',
      initialValues: { expr: sumM[2].trim(), var: sumM[3].trim(), lo: sumM[4].trim(), hi: sumM[5].trim() },
    };
  }

  // Roots
  const nrootM = s.match(/^nroot\(\s*([\s\S]+?)\s*,\s*([^)]+)\s*\)$/);
  if (nrootM) {
    return { templateId: 'nroot', initialValues: { rad: nrootM[1].trim(), n: nrootM[2].trim() } };
  }
  const cbrtM = s.match(/^cbrt\(\s*([\s\S]+)\s*\)$/);
  if (cbrtM) return { templateId: 'cbrt', initialValues: { rad: cbrtM[1].trim() } };
  const sqrtM = s.match(/^sqrt\(\s*([\s\S]+)\s*\)$/);
  if (sqrtM) return { templateId: 'sqrt', initialValues: { rad: sqrtM[1].trim() } };

  // Abs, factorial, binom, det
  const absM = s.match(/^abs\(\s*([\s\S]+)\s*\)$/);
  if (absM) return { templateId: 'abs', initialValues: { val: absM[1].trim() } };
  const factM = s.match(/^\(?([^()!]+)\)?!$/);
  if (factM && !factM[1].includes('=')) return { templateId: 'factorial', initialValues: { n: factM[1].trim() } };
  const binomM = s.match(/^nCr\(\s*([^,]+)\s*,\s*([^)]+)\s*\)$/);
  if (binomM) return { templateId: 'binom', initialValues: { n: binomM[1].trim(), r: binomM[2].trim() } };
  const detM = s.match(/^det\(\s*([\s\S]+)\s*\)$/);
  if (detM) return { templateId: 'det', initialValues: { arg: detM[1].trim() } };

  // Logs & trig
  const logbM = s.match(/^log\(\s*([^,]+)\s*,\s*([^)]+)\s*\)$/);
  if (logbM) return { templateId: 'logb', initialValues: { arg: logbM[1].trim(), base: logbM[2].trim() } };
  for (const fn of ['ln', 'log10', 'log2', 'sin', 'cos', 'tan', 'asin', 'acos', 'atan'] as const) {
    const m = s.match(new RegExp(`^${fn}\\(\\s*([\\s\\S]+)\\s*\\)$`));
    if (m) return { templateId: fn, initialValues: { arg: m[1].trim() } };
  }

  // Matrices [a, b; c, d]
  const matM = s.match(/^\[([\s\S]+)\]$/);
  if (matM && matM[1].includes(';')) {
    const rows = matM[1].split(';').map((r) => r.split(',').map((c) => c.trim()));
    if (rows.length === 2 && rows.every((r) => r.length === 2)) {
      return {
        templateId: 'mat2',
        initialValues: { m00: rows[0][0], m01: rows[0][1], m10: rows[1][0], m11: rows[1][1] },
      };
    }
    if (rows.length === 3 && rows.every((r) => r.length === 3)) {
      return {
        templateId: 'mat3',
        initialValues: {
          m00: rows[0][0], m01: rows[0][1], m02: rows[0][2],
          m10: rows[1][0], m11: rows[1][1], m12: rows[1][2],
          m20: rows[2][0], m21: rows[2][1], m22: rows[2][2],
        },
      };
    }
  }

  // Simple fraction (num) / (den) or a / b (only single top-level slash)
  const fracM = s.match(/^\(?([^/()]+)\)?\s*\/\s*\(?([^/()]+)\)?$/);
  if (fracM && !s.includes('=') && !s.includes('<') && !s.includes('>')) {
    return { templateId: 'frac', initialValues: { num: fracM[1].trim(), den: fracM[2].trim() } };
  }

  // Simple power base^exp (always keep two fillable boxes for base & exponent, including 2^3, 10^3, e^2, Arabic vars)
  const powM = s.match(/^(?:\(([^()]+)\)|([A-Za-z0-9_.\u0600-\u06FF]+))\s*\^\s*(?:\(([^()]+)\)|(-?[A-Za-z0-9_.\u0600-\u06FF]+))$/);
  if (powM) {
    const base = (powM[1] ?? powM[2] ?? '').trim();
    const exp = (powM[3] ?? powM[4] ?? '').trim();
    if (exp === '2') return { templateId: 'pow2', initialValues: { base, exp } };
    if (exp === '3') return { templateId: 'pow3', initialValues: { base, exp } };
    if (exp === '-1') return { templateId: 'pow_neg1', initialValues: { base, exp } };
    return { templateId: 'pow', initialValues: { base, exp } };
  }

  return { templateId: 'plain', initialValues: { expr: s } };
}

function wrapAtom(v: string): string {
  const t = v.trim();
  if (!t) return '';
  if (/^[A-Za-z0-9_.\u0600-\u06FF]+$/.test(t) || (t.startsWith('(') && t.endsWith(')'))) return t;
  return `(${t})`;
}

/** Convert structured box values deterministically into executable MathStudio syntax. */
export function templateToExpr(id: EquationTemplateId, v: Record<string, string>): string {
  const g = (k: string) => (v[k] ?? '').trim();
  switch (id) {
    case 'pow2':
    case 'pow3':
    case 'pow':
    case 'pow_neg1': {
      const b = g('base');
      const e = g('exp');
      if (!b || !e) return '';
      return `${wrapAtom(b)}^${wrapAtom(e)}`;
    }
    case 'sub': {
      const b = g('base');
      const s = g('sub');
      return b && s ? `${b}_${s}` : '';
    }
    case 'sqrt':
      return g('rad') ? `sqrt(${g('rad')})` : '';
    case 'cbrt':
      return g('rad') ? `cbrt(${g('rad')})` : '';
    case 'nroot':
      return g('n') && g('rad') ? `nroot(${g('rad')}, ${g('n')})` : '';
    case 'exp':
      return g('exp') ? `e^${wrapAtom(g('exp'))}` : '';
    case 'pow10':
      return g('exp') ? `10^${wrapAtom(g('exp'))}` : '';
    case 'pow2base':
      return g('exp') ? `2^${wrapAtom(g('exp'))}` : '';
    case 'abs':
      return g('val') ? `abs(${g('val')})` : '';
    case 'factorial':
      return g('n') ? `${wrapAtom(g('n'))}!` : '';
    case 'frac': {
      const n = g('num');
      const d = g('den');
      if (!n || !d) return '';
      return `${wrapAtom(n)} / ${wrapAtom(d)}`;
    }
    case 'frac_sum': {
      const a = g('a');
      const b = g('b');
      const c = g('c');
      if (!a || !b || !c) return '';
      return `(${a} + ${b}) / ${wrapAtom(c)}`;
    }
    case 'complex': {
      const re = g('re');
      const im = g('im');
      if (!re && !im) return '';
      if (!re) return `${im}i`;
      if (!im) return re;
      return `${re} + ${wrapAtom(im)}*i`;
    }
    case 'binom':
      return g('n') && g('r') ? `nCr(${g('n')}, ${g('r')})` : '';
    case 'diff1':
      return g('expr') && g('var') ? `diff(${g('expr')}, ${g('var')})` : '';
    case 'diff2':
      return g('expr') && g('var') ? `diff(${g('expr')}, ${g('var')}, 2)` : '';
    case 'int_indef':
      return g('expr') && g('var') ? `integrate(${g('expr')}, ${g('var')})` : '';
    case 'int_def':
      return g('expr') && g('var') && g('lo') && g('hi')
        ? `integrate(${g('expr')}, ${g('var')}, ${g('lo')}, ${g('hi')})`
        : '';
    case 'lim':
      return g('expr') && g('var') && g('to') ? `lim(${g('expr')}, ${g('var')}, ${g('to')})` : '';
    case 'sum':
      return g('expr') && g('var') && g('lo') && g('hi')
        ? `sum(${g('expr')}, ${g('var')}, ${g('lo')}, ${g('hi')})`
        : '';
    case 'prod':
      return g('expr') && g('var') && g('lo') && g('hi')
        ? `prod(${g('expr')}, ${g('var')}, ${g('lo')}, ${g('hi')})`
        : '';
    case 'fn_def':
      return g('name') && g('var') && g('expr') ? `${g('name')}(${g('var')}) = ${g('expr')}` : '';
    case 'ln':
    case 'log10':
    case 'log2':
    case 'sin':
    case 'cos':
    case 'tan':
    case 'asin':
    case 'acos':
    case 'atan':
    case 'det':
      return g('arg') ? `${id}(${g('arg')})` : '';
    case 'logb':
      return g('base') && g('arg') ? `log(${g('arg')}, ${g('base')})` : '';
    case 'mat2': {
      const cells = ['m00', 'm01', 'm10', 'm11'].map(g);
      if (cells.some((c) => !c)) return '';
      return `[${cells[0]}, ${cells[1]}; ${cells[2]}, ${cells[3]}]`;
    }
    case 'mat3': {
      const cells = ['m00', 'm01', 'm02', 'm10', 'm11', 'm12', 'm20', 'm21', 'm22'].map(g);
      if (cells.some((c) => !c)) return '';
      return `[${cells[0]}, ${cells[1]}, ${cells[2]}; ${cells[3]}, ${cells[4]}, ${cells[5]}; ${cells[6]}, ${cells[7]}, ${cells[8]}]`;
    }
    case 'plain':
    default:
      return g('expr');
  }
}

interface EquationBoxEditorProps {
  topPx: number;
  leftPx: number;
  templateId: EquationTemplateId;
  initialValues: Record<string, string>;
  angleMode: AngleMode;
  precision: number;
  numberFormat: NumberFormat;
  unitSystem: UnitSystem;
  onCommit: (expr: string, templateId: EquationTemplateId, values: Record<string, string>) => void;
  onCancel: () => void;
}

/**
 * Simple, rock-solid Microsoft Word-style fillable box equation editor.
 * Uses pure native HTML <input> boxes (zero MathLive shadow-DOM errors or LaTeX bugs).
 * Move between boxes with Tab / Arrow keys / Enter; pressing Enter once all boxes
 * are filled finalizes straight into textbook KaTeX mathematical notation in the editor.
 */
export const EquationBoxEditor: React.FC<EquationBoxEditorProps> = ({
  topPx,
  leftPx,
  templateId,
  initialValues,
  angleMode,
  precision,
  numberFormat,
  unitSystem,
  onCommit,
  onCancel,
}) => {
  const { lang } = useI18n();
  const spec = TEMPLATE_SPECS[templateId];
  const [values, setValues] = useState<Record<string, string>>({
    ...spec.defaults,
    ...initialValues,
  });
  const inputRefs = useRef<Record<string, HTMLInputElement | null>>({});

  useEffect(() => {
    // Focus the first empty box (or the first box when editing an already-filled equation)
    const firstEmpty = spec.fields.find((k) => !(values[k] ?? '').trim());
    const target = firstEmpty ?? spec.fields[0];
    setTimeout(() => {
      const el = inputRefs.current[target];
      el?.focus();
      el?.select();
    }, 10);
  }, [templateId]);

  const builtExpr = useMemo(() => templateToExpr(templateId, values), [templateId, values]);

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

  const updateField = (key: string, nextVal: string) => {
    setValues((prev) => ({ ...prev, [key]: nextVal }));
  };

  const handleKeyDown = (fieldKey: string, e: React.KeyboardEvent<HTMLInputElement>) => {
    const idx = spec.fields.indexOf(fieldKey);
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
        if (builtExpr) onCommit(builtExpr, templateId, values);
        return;
      }
      // If another box is still empty, jump right into it first!
      const nextEmpty = spec.fields.find((k, i) => i > idx && !(values[k] ?? '').trim())
        ?? spec.fields.find((k) => !(values[k] ?? '').trim());
      if (nextEmpty && nextEmpty !== fieldKey) {
        inputRefs.current[nextEmpty]?.focus();
        inputRefs.current[nextEmpty]?.select();
        return;
      }
      // All boxes filled → finalize equation straight to textbook notation!
      if (builtExpr) onCommit(builtExpr, templateId, values);
      return;
    }
    if (e.key === 'ArrowRight' && e.currentTarget.selectionStart === e.currentTarget.value.length) {
      const next = spec.fields[idx + 1];
      if (next) {
        e.preventDefault();
        inputRefs.current[next]?.focus();
        inputRefs.current[next]?.select();
      }
    } else if (e.key === 'ArrowLeft' && e.currentTarget.selectionStart === 0) {
      const prev = spec.fields[idx - 1];
      if (prev) {
        e.preventDefault();
        inputRefs.current[prev]?.focus();
        inputRefs.current[prev]?.select();
      }
    }
  };

  const renderBox = (
    key: string,
    opts?: { small?: boolean; wide?: boolean; placeholder?: string; label?: string }
  ) => {
    const val = values[key] ?? '';
    const isSmall = opts?.small;
    const widthCh = opts?.wide ? Math.max(12, Math.min(34, val.length + 3)) : Math.max(isSmall ? 2.6 : 3.4, Math.min(18, val.length + 1.6));
    return (
      <input
        ref={(el) => {
          inputRefs.current[key] = el;
        }}
        type="text"
        value={val}
        onChange={(e) => updateField(key, e.target.value)}
        onKeyDown={(e) => handleKeyDown(key, e)}
        placeholder={opts?.placeholder ?? ''}
        aria-label={opts?.label ?? key}
        spellCheck={false}
        autoComplete="off"
        dir="ltr"
        className={`eq-box-input ${isSmall ? 'eq-box-input-sm' : ''} ${val.trim() ? 'is-filled' : ''}`}
        style={{ width: `${widthCh}ch` }}
      />
    );
  };

  const renderStructure = () => {
    switch (templateId) {
      case 'pow2':
      case 'pow3':
      case 'pow':
      case 'pow_neg1':
        return (
          <div className="inline-flex items-start gap-0.5 math-ltr">
            <div className="mt-2">{renderBox('base', { label: lang === 'ar' ? 'الأساس' : 'Base' })}</div>
            <div className="-mt-1">{renderBox('exp', { small: true, label: lang === 'ar' ? 'الأس' : 'Exponent' })}</div>
          </div>
        );
      case 'sub':
        return (
          <div className="inline-flex items-end gap-0.5 math-ltr">
            <div className="mb-1.5">{renderBox('base', { label: 'Base' })}</div>
            <div className="-mb-1">{renderBox('sub', { small: true, label: 'Subscript' })}</div>
          </div>
        );
      case 'exp':
      case 'pow10':
      case 'pow2base': {
        const baseText = templateId === 'exp' ? 'e' : templateId === 'pow10' ? '10' : '2';
        return (
          <div className="inline-flex items-start gap-0.5 math-ltr">
            <span className="text-[20px] font-serif italic mt-1.5 px-0.5">{baseText}</span>
            <div className="-mt-1">{renderBox('exp', { small: true, label: 'Exponent' })}</div>
          </div>
        );
      }
      case 'sqrt':
        return (
          <div className="inline-flex items-center math-ltr">
            <span className="text-[26px] leading-none font-serif select-none -mr-0.5">√</span>
            <div className="border-t-2 pt-1 px-1" style={{ borderColor: 'var(--ide-text-bright)' }}>
              {renderBox('rad', { label: 'Radicand' })}
            </div>
          </div>
        );
      case 'cbrt':
        return (
          <div className="inline-flex items-center math-ltr">
            <span className="text-[12px] font-semibold -mt-4 -mr-1 select-none">3</span>
            <span className="text-[26px] leading-none font-serif select-none -mr-0.5">√</span>
            <div className="border-t-2 pt-1 px-1" style={{ borderColor: 'var(--ide-text-bright)' }}>
              {renderBox('rad', { label: 'Radicand' })}
            </div>
          </div>
        );
      case 'nroot':
        return (
          <div className="inline-flex items-center math-ltr">
            <div className="-mt-4 -mr-1">{renderBox('n', { small: true, label: 'Index' })}</div>
            <span className="text-[26px] leading-none font-serif select-none -mr-0.5">√</span>
            <div className="border-t-2 pt-1 px-1" style={{ borderColor: 'var(--ide-text-bright)' }}>
              {renderBox('rad', { label: 'Radicand' })}
            </div>
          </div>
        );
      case 'abs':
        return (
          <div className="inline-flex items-center gap-1 math-ltr">
            <span className="text-[24px] leading-none font-serif select-none">|</span>
            {renderBox('val', { label: 'Value' })}
            <span className="text-[24px] leading-none font-serif select-none">|</span>
          </div>
        );
      case 'factorial':
        return (
          <div className="inline-flex items-center gap-0.5 math-ltr">
            {renderBox('n', { label: 'n' })}
            <span className="text-[22px] font-serif select-none">!</span>
          </div>
        );
      case 'frac':
        return (
          <div className="inline-flex flex-col items-center gap-1 math-ltr px-1">
            {renderBox('num', { label: lang === 'ar' ? 'البسط' : 'Numerator' })}
            <div className="w-full min-w-[48px] h-[2px]" style={{ backgroundColor: 'var(--ide-text-bright)' }} />
            {renderBox('den', { label: lang === 'ar' ? 'المقام' : 'Denominator' })}
          </div>
        );
      case 'frac_sum':
        return (
          <div className="inline-flex flex-col items-center gap-1 math-ltr px-1">
            <div className="inline-flex items-center gap-1">
              {renderBox('a', { label: 'a' })}
              <span className="text-[16px] font-serif">+</span>
              {renderBox('b', { label: 'b' })}
            </div>
            <div className="w-full min-w-[80px] h-[2px]" style={{ backgroundColor: 'var(--ide-text-bright)' }} />
            {renderBox('c', { label: 'c' })}
          </div>
        );
      case 'complex':
        return (
          <div className="inline-flex items-center gap-1 math-ltr">
            {renderBox('re', { label: 'Real' })}
            <span className="text-[16px] font-serif">+</span>
            {renderBox('im', { label: 'Imaginary' })}
            <span className="text-[18px] font-serif italic">i</span>
          </div>
        );
      case 'binom':
        return (
          <div className="inline-flex items-center gap-0.5 math-ltr">
            <span className="text-[36px] leading-none font-serif font-light select-none">(</span>
            <div className="flex flex-col items-center gap-1">
              {renderBox('n', { small: true, label: 'n' })}
              {renderBox('r', { small: true, label: 'r' })}
            </div>
            <span className="text-[36px] leading-none font-serif font-light select-none">)</span>
          </div>
        );
      case 'diff1':
      case 'diff2':
        return (
          <div className="inline-flex items-center gap-2 math-ltr">
            <div className="inline-flex flex-col items-center gap-0.5">
              <span className="text-[15px] font-serif italic leading-none">
                {templateId === 'diff2' ? 'd²' : 'd'}
              </span>
              <div className="w-full min-w-[42px] h-[1.5px]" style={{ backgroundColor: 'var(--ide-text-bright)' }} />
              <div className="inline-flex items-center gap-0.5">
                <span className="text-[14px] font-serif italic">d</span>
                {renderBox('var', { small: true, label: 'Variable' })}
                {templateId === 'diff2' && <span className="text-[11px] -mt-2">2</span>}
              </div>
            </div>
            <span className="text-[22px] font-serif font-light">(</span>
            {renderBox('expr', { wide: true, label: 'Expression' })}
            <span className="text-[22px] font-serif font-light">)</span>
          </div>
        );
      case 'int_indef':
        return (
          <div className="inline-flex items-center gap-1.5 math-ltr">
            <span className="text-[32px] leading-none font-serif select-none">∫</span>
            {renderBox('expr', { wide: true, label: 'Integrand' })}
            <span className="text-[17px] font-serif italic">d</span>
            {renderBox('var', { small: true, label: 'Variable' })}
          </div>
        );
      case 'int_def':
        return (
          <div className="inline-flex items-center gap-1.5 math-ltr">
            <div className="inline-flex items-center">
              <span className="text-[38px] leading-none font-serif select-none">∫</span>
              <div className="flex flex-col justify-between gap-2 -ml-0.5">
                {renderBox('hi', { small: true, label: 'Upper bound' })}
                {renderBox('lo', { small: true, label: 'Lower bound' })}
              </div>
            </div>
            {renderBox('expr', { wide: true, label: 'Integrand' })}
            <span className="text-[17px] font-serif italic">d</span>
            {renderBox('var', { small: true, label: 'Variable' })}
          </div>
        );
      case 'lim':
        return (
          <div className="inline-flex items-center gap-2 math-ltr">
            <div className="inline-flex flex-col items-center gap-0.5">
              <span className="text-[16px] font-serif leading-none">lim</span>
              <div className="inline-flex items-center gap-0.5">
                {renderBox('var', { small: true, label: 'Variable' })}
                <span className="text-[12px]">→</span>
                {renderBox('to', { small: true, label: 'Target' })}
              </div>
            </div>
            {renderBox('expr', { wide: true, label: 'Expression' })}
          </div>
        );
      case 'sum':
      case 'prod':
        return (
          <div className="inline-flex items-center gap-2 math-ltr">
            <div className="inline-flex flex-col items-center gap-0.5">
              {renderBox('hi', { small: true, label: 'Upper' })}
              <span className="text-[26px] leading-none font-serif select-none">
                {templateId === 'prod' ? '∏' : '∑'}
              </span>
              <div className="inline-flex items-center gap-0.5">
                {renderBox('var', { small: true, label: 'Index' })}
                <span className="text-[11px]">=</span>
                {renderBox('lo', { small: true, label: 'Start' })}
              </div>
            </div>
            {renderBox('expr', { wide: true, label: 'Term' })}
          </div>
        );
      case 'fn_def':
        return (
          <div className="inline-flex items-center gap-1 math-ltr">
            {renderBox('name', { small: true, label: 'Function name' })}
            <span className="text-[18px] font-serif">(</span>
            {renderBox('var', { small: true, label: 'Variable' })}
            <span className="text-[18px] font-serif">) =</span>
            {renderBox('expr', { wide: true, label: 'Expression' })}
          </div>
        );
      case 'logb':
        return (
          <div className="inline-flex items-center gap-1 math-ltr">
            <span className="text-[17px] font-serif">log</span>
            <div className="mt-3 -ml-0.5">{renderBox('base', { small: true, label: 'Base' })}</div>
            <span className="text-[19px] font-serif">(</span>
            {renderBox('arg', { label: 'Value' })}
            <span className="text-[19px] font-serif">)</span>
          </div>
        );
      case 'ln':
      case 'log10':
      case 'log2':
      case 'sin':
      case 'cos':
      case 'tan':
      case 'asin':
      case 'acos':
      case 'atan':
      case 'det': {
        const displayName =
          templateId === 'log10'
            ? 'log₁₀'
            : templateId === 'log2'
            ? 'log₂'
            : templateId === 'asin'
            ? 'sin⁻¹'
            : templateId === 'acos'
            ? 'cos⁻¹'
            : templateId === 'atan'
            ? 'tan⁻¹'
            : templateId;
        return (
          <div className="inline-flex items-center gap-1 math-ltr">
            <span className="text-[17px] font-serif">{displayName}</span>
            <span className="text-[19px] font-serif">(</span>
            {renderBox('arg', { label: 'Argument' })}
            <span className="text-[19px] font-serif">)</span>
          </div>
        );
      }
      case 'mat2':
        return (
          <div className="inline-flex items-center gap-1 math-ltr">
            <span className="text-[46px] font-light leading-none select-none">[</span>
            <div className="grid grid-cols-2 gap-1.5">
              {renderBox('m00', { small: true })}
              {renderBox('m01', { small: true })}
              {renderBox('m10', { small: true })}
              {renderBox('m11', { small: true })}
            </div>
            <span className="text-[46px] font-light leading-none select-none">]</span>
          </div>
        );
      case 'mat3':
        return (
          <div className="inline-flex items-center gap-1 math-ltr">
            <span className="text-[68px] font-light leading-none select-none">[</span>
            <div className="grid grid-cols-3 gap-1">
              {renderBox('m00', { small: true })}
              {renderBox('m01', { small: true })}
              {renderBox('m02', { small: true })}
              {renderBox('m10', { small: true })}
              {renderBox('m11', { small: true })}
              {renderBox('m12', { small: true })}
              {renderBox('m20', { small: true })}
              {renderBox('m21', { small: true })}
              {renderBox('m22', { small: true })}
            </div>
            <span className="text-[68px] font-light leading-none select-none">]</span>
          </div>
        );
      case 'plain':
      default:
        return (
          <div className="inline-flex items-center gap-1 math-ltr">
            {renderBox('expr', { wide: true, placeholder: '2x + 3', label: 'Equation' })}
          </div>
        );
    }
  };

  return (
    <div
      className="pointer-events-auto absolute z-30 flex items-center gap-3 px-3 py-2 rounded-[7px] border shadow-2xl"
      style={{
        top: Math.max(8, topPx),
        left: leftPx,
        maxWidth: `calc(100% - ${leftPx + 16}px)`,
        backgroundColor: 'var(--ide-bg-sidebar)',
        borderColor: 'var(--ide-border-focus)',
      }}
      dir="ltr"
      onMouseDown={(e) => e.stopPropagation()}
    >
      {/* Visual fillable-box math structure */}
      <div className="flex items-center overflow-x-auto thin-scroll py-0.5">
        {renderStructure()}
      </div>

      {/* Live formatted expression & evaluated result preview */}
      {previewResult && previewResult.status === 'ok' && (previewResult.latex || previewResult.text) && (
        <div
          className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-[4px] shrink-0 text-[13.5px]"
          style={{
            backgroundColor: 'var(--ide-accent-soft)',
            color: 'var(--ide-inline-result)',
          }}
        >
          {templateId === 'plain' && previewResult.inputLatex && (
            <span className="text-[var(--ide-text-bright)]">
              <MathTex latex={previewResult.inputLatex} />
            </span>
          )}
          <ArrowRight size={12} className="opacity-70" />
          {previewResult.latex ? (
            <MathTex latex={previewResult.latex} />
          ) : (
            <span className="font-mono-code">{previewResult.text}</span>
          )}
        </div>
      )}

      {/* Action buttons */}
      <div className="flex items-center gap-1 shrink-0 ps-1 border-s" style={{ borderColor: 'var(--ide-border)' }}>
        <button
          type="button"
          onClick={() => builtExpr && onCommit(builtExpr, templateId, values)}
          disabled={!builtExpr}
          className="w-7 h-7 rounded-[4px] flex items-center justify-center text-white cursor-pointer disabled:opacity-40"
          style={{ backgroundColor: 'var(--ide-accent)' }}
          title={lang === 'ar' ? 'اعتماد وإدراج (Enter)' : 'Insert / Apply (Enter)'}
          aria-label="Apply equation"
        >
          <Check size={14} />
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="w-7 h-7 rounded-[4px] flex items-center justify-center hover:bg-white/10 cursor-pointer"
          style={{ color: 'var(--ide-text-muted)' }}
          title={lang === 'ar' ? 'إلغاء (Esc)' : 'Cancel (Esc)'}
          aria-label="Cancel equation"
        >
          <X size={14} />
        </button>
      </div>
    </div>
  );
};
