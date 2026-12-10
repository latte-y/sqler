import { useEffect, useRef } from 'react';
import { EditorState, Prec } from '@codemirror/state';
import { EditorView, drawSelection, highlightActiveLine, keymap, lineNumbers } from '@codemirror/view';
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
import {
  HighlightStyle,
  indentOnInput,
  syntaxHighlighting,
  bracketMatching,
} from '@codemirror/language';
import {
  autocompletion,
  closeBrackets,
  closeBracketsKeymap,
  closeCompletion,
  completionKeymap,
} from '@codemirror/autocomplete';
import { PostgreSQL, sql } from '@codemirror/lang-sql';
import { tags as t } from '@lezer/highlight';

export interface EditorSchema {
  [table: string]: string[];
}

interface Props {
  initialValue: string;
  schema: EditorSchema;
  onChange: (value: string) => void;
  /** Ctrl/Cmd + Enter */
  onRun: () => void;
  /** Ctrl/Cmd + Shift + Enter */
  onSubmit: () => void;
  ariaLabel: string;
}

// 配色は global.css のトークンに合わせた暗色。背景（#0a0d12）に対して本文・キーワード・文字列・数値はいずれも AA 以上。
const highlight = HighlightStyle.define([
  { tag: t.keyword, color: '#9db0ff', fontWeight: '600' },
  { tag: [t.string, t.special(t.string)], color: '#f0b872' },
  { tag: [t.number, t.bool, t.null], color: '#c4a7ff' },
  { tag: [t.comment, t.lineComment, t.blockComment], color: '#7a8799', fontStyle: 'italic' },
  { tag: [t.typeName, t.standard(t.name)], color: '#5fd7c7' },
  { tag: [t.operator, t.punctuation], color: '#9aa8bd' },
]);

const theme = EditorView.theme(
  {
    '&': {
      fontSize: '14px',
      backgroundColor: '#0a0d12',
      color: '#d9e0ea',
    },
    '&.cm-focused': { outline: 'none' },
    '.cm-scroller': { fontFamily: 'var(--font-mono)', lineHeight: '1.65' },
    '.cm-content': { caretColor: '#8fa6ff', padding: '10px 0' },
    '.cm-cursor, .cm-dropCursor': { borderLeftColor: '#8fa6ff', borderLeftWidth: '2px' },
    '&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection':
      { backgroundColor: '#2c3a63' },
    '.cm-gutters': { backgroundColor: '#0a0d12', color: '#5f6c7e', border: 'none', borderRight: '1px solid #1c232d' },
    '.cm-lineNumbers .cm-gutterElement': { padding: '0 10px 0 14px' },
    '.cm-activeLine': { backgroundColor: '#ffffff08' },
    '.cm-activeLineGutter': { backgroundColor: '#ffffff08', color: '#93a0b2' },
    '&.cm-focused .cm-matchingBracket': { backgroundColor: '#2c3a63', outline: 'none' },
    '.cm-tooltip': {
      backgroundColor: '#1c232d',
      border: '1px solid #3a4658',
      borderRadius: '6px',
      color: '#d9e0ea',
      overflow: 'hidden',
    },
    '.cm-tooltip-autocomplete > ul': { fontFamily: 'var(--font-mono)', fontSize: '13px' },
    '.cm-tooltip-autocomplete ul li[aria-selected]': { backgroundColor: '#26304f', color: '#f1f5fa' },
    '.cm-completionDetail': { color: '#93a0b2' },
    '.cm-completionMatchedText': { color: '#9db0ff', textDecoration: 'none', fontWeight: '700' },
  },
  { dark: true },
);

export default function SqlEditor({ initialValue, schema, onChange, onRun, onSubmit, ariaLabel }: Props) {
  const host = useRef<HTMLDivElement>(null);
  // 最新のコールバックを参照するための ref（エディタは 1 回だけ作る）
  const cb = useRef({ onChange, onRun, onSubmit });
  cb.current = { onChange, onRun, onSubmit };

  useEffect(() => {
    if (!host.current) return;
    const view = new EditorView({
      parent: host.current,
      state: EditorState.create({
        doc: initialValue,
        extensions: [
          Prec.highest(
            keymap.of([
              {
                key: 'Mod-Shift-Enter',
                run: (v) => {
                  closeCompletion(v);
                  cb.current.onSubmit();
                  return true;
                },
              },
              {
                key: 'Mod-Enter',
                run: (v) => {
                  // 補完候補が開いたままにならないよう、実行前に閉じる
                  closeCompletion(v);
                  cb.current.onRun();
                  return true;
                },
              },
            ]),
          ),
          lineNumbers(),
          history(),
          drawSelection(),
          highlightActiveLine(),
          indentOnInput(),
          bracketMatching(),
          closeBrackets(),
          autocompletion({ closeOnBlur: true }),
          sql({ dialect: PostgreSQL, schema, upperCaseKeywords: true }),
          syntaxHighlighting(highlight),
          keymap.of([...closeBracketsKeymap, ...defaultKeymap, ...historyKeymap, ...completionKeymap, indentWithTab]),
          EditorView.lineWrapping,
          EditorView.domEventHandlers({
            blur: (_e, view) => {
              closeCompletion(view);
            },
          }),
          EditorView.contentAttributes.of({ 'aria-label': ariaLabel, spellcheck: 'false' }),
          EditorView.updateListener.of((u) => {
            if (u.docChanged) cb.current.onChange(u.state.doc.toString());
          }),
          theme,
        ],
      }),
    });
    return () => view.destroy();
    // 初期値とスキーマはマウント時のみ使う
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return <div ref={host} className="editor-host min-h-0 flex-1" />;
}
