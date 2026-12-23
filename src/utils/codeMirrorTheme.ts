import { EditorView } from '@codemirror/view';
import { HighlightStyle, syntaxHighlighting } from '@codemirror/language';
import { tags as t } from '@lezer/highlight';
import { Extension } from '@codemirror/state';
import { ThemeId } from '../types/ide';

const darkPlusEditor = EditorView.theme(
  {
    '&': { color: '#d4d4d4', backgroundColor: '#1e1e1e' },
    '.cm-content': { caretColor: '#aeafad' },
    '.cm-cursor, .cm-dropCursor': { borderLeftColor: '#aeafad', borderLeftWidth: '2px' },
    '&.cm-focused .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection': {
      backgroundColor: '#264f78',
    },
    '.cm-activeLine': { backgroundColor: 'rgba(255, 255, 255, 0.04)' },
    '.cm-selectionMatch': { backgroundColor: 'rgba(234, 92, 0, 0.22)' },
    '&.cm-focused .cm-matchingBracket': { backgroundColor: 'rgba(0, 100, 0, 0.25)', outline: '1px solid #888' },
    '.cm-gutters': { backgroundColor: '#1e1e1e', color: '#858585' },
  },
  { dark: true }
);

const darkPlusHighlight = HighlightStyle.define([
  { tag: [t.keyword, t.controlKeyword, t.moduleKeyword, t.operatorKeyword], color: '#c586c0', fontWeight: '600' },
  { tag: [t.definitionKeyword, t.modifier, t.typeName, t.bool, t.null, t.atom], color: '#569cd6' },
  { tag: [t.function(t.variableName), t.function(t.propertyName), t.labelName], color: '#dcdcaa' },
  { tag: [t.variableName, t.propertyName, t.attributeName], color: '#9cdcfe' },
  { tag: [t.unit], color: '#4ec9b0', fontWeight: '500' },
  { tag: [t.className, t.namespace, t.macroName], color: '#4ec9b0' },
  { tag: [t.string, t.special(t.string), t.regexp], color: '#ce9178' },
  { tag: [t.number, t.integer, t.float], color: '#b5cea8' },
  { tag: [t.comment, t.lineComment, t.blockComment], color: '#6a9955', fontStyle: 'italic' },
  { tag: [t.operator], color: '#d4d4d4' },
  { tag: [t.heading], color: '#569cd6', fontWeight: 'bold' },
  { tag: [t.link, t.url], color: '#3794ff', textDecoration: 'underline' },
  { tag: [t.invalid], color: '#f44747' },
]);

const lightPlusEditor = EditorView.theme(
  {
    '&': { color: '#1e1e1e', backgroundColor: '#ffffff' },
    '.cm-content': { caretColor: '#000000' },
    '.cm-cursor, .cm-dropCursor': { borderLeftColor: '#000000', borderLeftWidth: '2px' },
    '&.cm-focused .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection': {
      backgroundColor: '#add6ff',
    },
    '.cm-activeLine': { backgroundColor: 'rgba(0, 0, 0, 0.03)' },
    '.cm-gutters': { backgroundColor: '#ffffff', color: '#237893' },
  },
  { dark: false }
);

const lightPlusHighlight = HighlightStyle.define([
  { tag: [t.keyword, t.controlKeyword, t.moduleKeyword], color: '#af00db', fontWeight: '600' },
  { tag: [t.definitionKeyword, t.bool, t.null, t.atom], color: '#0000ff' },
  { tag: [t.function(t.variableName)], color: '#795e26' },
  { tag: [t.variableName, t.propertyName], color: '#001080' },
  { tag: [t.unit, t.typeName, t.className], color: '#267f99' },
  { tag: [t.string], color: '#a31515' },
  { tag: [t.number, t.integer, t.float], color: '#098658' },
  { tag: [t.comment, t.lineComment], color: '#008000', fontStyle: 'italic' },
  { tag: [t.heading], color: '#0066b8', fontWeight: 'bold' },
  { tag: [t.invalid], color: '#cd3131' },
]);

const githubDarkEditor = EditorView.theme(
  {
    '&': { color: '#c9d1d9', backgroundColor: '#0d1117' },
    '.cm-content': { caretColor: '#58a6ff' },
    '.cm-cursor, .cm-dropCursor': { borderLeftColor: '#58a6ff', borderLeftWidth: '2px' },
    '&.cm-focused .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection': {
      backgroundColor: '#1f3f66',
    },
    '.cm-activeLine': { backgroundColor: 'rgba(110, 118, 129, 0.12)' },
    '.cm-gutters': { backgroundColor: '#0d1117', color: '#6e7681' },
  },
  { dark: true }
);

const githubDarkHighlight = HighlightStyle.define([
  { tag: [t.keyword, t.controlKeyword], color: '#ff7b72', fontWeight: '600' },
  { tag: [t.function(t.variableName)], color: '#d2a8ff' },
  { tag: [t.variableName, t.propertyName], color: '#79c0ff' },
  { tag: [t.unit, t.className, t.typeName], color: '#7ee787' },
  { tag: [t.string], color: '#a5d6ff' },
  { tag: [t.number, t.bool], color: '#ffa657' },
  { tag: [t.comment], color: '#8b949e', fontStyle: 'italic' },
  { tag: [t.heading], color: '#79c0ff', fontWeight: 'bold' },
]);

const monokaiEditor = EditorView.theme(
  {
    '&': { color: '#f8f8f2', backgroundColor: '#272822' },
    '.cm-content': { caretColor: '#f8f8f0' },
    '.cm-cursor, .cm-dropCursor': { borderLeftColor: '#f8f8f0', borderLeftWidth: '2px' },
    '&.cm-focused .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection': {
      backgroundColor: '#49483e',
    },
    '.cm-activeLine': { backgroundColor: 'rgba(255, 255, 255, 0.04)' },
    '.cm-gutters': { backgroundColor: '#272822', color: '#90908a' },
  },
  { dark: true }
);

const monokaiHighlight = HighlightStyle.define([
  { tag: [t.keyword, t.controlKeyword, t.operator], color: '#f92672', fontWeight: '600' },
  { tag: [t.definitionKeyword, t.typeName, t.unit], color: '#66d9ef' },
  { tag: [t.function(t.variableName), t.className], color: '#a6e22e' },
  { tag: [t.string], color: '#e6db74' },
  { tag: [t.number, t.bool], color: '#ae81ff' },
  { tag: [t.comment], color: '#75715e', fontStyle: 'italic' },
  { tag: [t.heading], color: '#a6e22e', fontWeight: 'bold' },
]);

const iosLightEditor = EditorView.theme(
  {
    '&': { color: '#1c1c1e', backgroundColor: '#ffffff' },
    '.cm-content': { caretColor: '#007aff' },
    '.cm-cursor, .cm-dropCursor': { borderLeftColor: '#007aff', borderLeftWidth: '2px' },
    '&.cm-focused .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection': {
      backgroundColor: 'rgba(0, 122, 255, 0.2)',
    },
    '.cm-activeLine': { backgroundColor: 'rgba(0, 122, 255, 0.04)' },
    '.cm-gutters': { backgroundColor: '#ffffff', color: '#8e8e93' },
  },
  { dark: false }
);

const iosDarkEditor = EditorView.theme(
  {
    '&': { color: '#e5e5ea', backgroundColor: '#1c1c1e' },
    '.cm-content': { caretColor: '#0a84ff' },
    '.cm-cursor, .cm-dropCursor': { borderLeftColor: '#0a84ff', borderLeftWidth: '2px' },
    '&.cm-focused .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection': {
      backgroundColor: 'rgba(10, 132, 255, 0.32)',
    },
    '.cm-activeLine': { backgroundColor: 'rgba(255, 255, 255, 0.05)' },
    '.cm-gutters': { backgroundColor: '#1c1c1e', color: '#636366' },
  },
  { dark: true }
);

export function getCodeMirrorTheme(themeId: ThemeId): Extension {
  switch (themeId) {
    case 'light-plus':
      return [lightPlusEditor, syntaxHighlighting(lightPlusHighlight)];
    case 'github-dark':
      return [githubDarkEditor, syntaxHighlighting(githubDarkHighlight)];
    case 'monokai':
      return [monokaiEditor, syntaxHighlighting(monokaiHighlight)];
    case 'ios-light':
      return [iosLightEditor, syntaxHighlighting(lightPlusHighlight)];
    case 'ios-dark':
      return [iosDarkEditor, syntaxHighlighting(darkPlusHighlight)];
    case 'dark-plus':
    default:
      return [darkPlusEditor, syntaxHighlighting(darkPlusHighlight)];
  }
}

export const THEME_METADATA: Record<
  ThemeId,
  { name: string; kind: 'Dark' | 'Light'; description: string; swatches: string[] }
> = {
  'dark-plus': {
    name: 'Dark+ (VS Code)',
    kind: 'Dark',
    description: 'Classic high-legibility dark workbench theme.',
    swatches: ['#1e1e1e', '#252526', '#007acc', '#c586c0', '#4ec9b0'],
  },
  'light-plus': {
    name: 'Light+ (VS Code)',
    kind: 'Light',
    description: 'Bright daylight worksheet theme with dark activity rail.',
    swatches: ['#ffffff', '#f3f3f3', '#0066b8', '#af00db', '#098658'],
  },
  'github-dark': {
    name: 'GitHub Dark',
    kind: 'Dark',
    description: 'Deep slate canvas with calm sky and mint syntax hues.',
    swatches: ['#0d1117', '#161b22', '#58a6ff', '#ff7b72', '#7ee787'],
  },
  monokai: {
    name: 'Monokai Classic',
    kind: 'Dark',
    description: 'Warm charcoal with crisp lime, magenta, and gold accents.',
    swatches: ['#272822', '#1e1f1c', '#a6e22e', '#f92672', '#e6db74'],
  },
  'ios-light': {
    name: 'iOS Light',
    kind: 'Light',
    description: 'Clean Apple-inspired light surface with system blue accents.',
    swatches: ['#ffffff', '#f2f2f7', '#007aff', '#34c759', '#ff9500'],
  },
  'ios-dark': {
    name: 'iOS Dark',
    kind: 'Dark',
    description: 'Soft charcoal dark theme tailored for tablets and phones.',
    swatches: ['#1c1c1e', '#141416', '#0a84ff', '#30d158', '#ffd60a'],
  },
};
