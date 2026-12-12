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

// 配色は VS Code の Dark+。背景（#1e1e1e）に対して本文・キーワード・文字列・数値・コメントはいずれも AA 以上。
const highlight = HighlightStyle.define([
  { tag: t.keyword, color: '#569cd6' },
  { tag: [t.string, t.special(t.string)], color: '#ce9178' },
  { tag: [t.number], color: '#b5cea8' },
  { tag: [t.bool, t.null], color: '#569cd6' },
  { tag: [t.comment, t.lineComment, t.blockComment], color: '#6a9955' },
  { tag: [t.typeName, t.standard(t.name)], color: '#4ec9b0' },
  { tag: [t.operator, t.punctuation], color: '#d4d4d4' },
]);

const theme = EditorView.theme(
  {
    '&': {
      fontSize: '14px',
      backgroundColor: '#1e1e1e',
      color: '#d4d4d4',
    },
    '&.cm-focused': { outline: 'none' },
    '.cm-scroller': { fontFamily: 'var(--font-mono)', lineHeight: '1.65' },
    '.cm-content': { caretColor: '#aeafad', padding: '10px 0' },
    '.cm-cursor, .cm-dropCursor': { borderLeftColor: '#aeafad', borderLeftWidth: '2px' },
    '&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection':
      { backgroundColor: '#264f78' },
    '.cm-gutters': { backgroundColor: '#1e1e1e', color: '#858585', border: 'none', borderRight: '1px solid #2d2d2d' },
    '.cm-lineNumbers .cm-gutterElement': { padding: '0 10px 0 14px' },
    '.cm-activeLine': { backgroundColor: '#ffffff0a' },
    '.cm-activeLineGutter': { backgroundColor: '#ffffff0a', color: '#c6c6c6' },
    '&.cm-focused .cm-matchingBracket': { backgroundColor: '#0064001a', outline: '1px solid #888888' },
    '.cm-tooltip': {
      backgroundColor: '#252526',
      border: '1px solid #454545',
      borderRadius: '6px',
      color: '#d4d4d4',
      overflow: 'hidden',
    },
    '.cm-tooltip-autocomplete > ul': { fontFamily: 'var(--font-mono)', fontSize: '13px' },
    '.cm-tooltip-autocomplete ul li[aria-selected]': { backgroundColor: '#04395e', color: '#ffffff' },
    '.cm-completionDetail': { color: '#a0a0a0' },
    '.cm-completionMatchedText': { color: '#2aaaff', textDecoration: 'none', fontWeight: '700' },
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
