import { useEffect, useRef } from 'react';
import { Compartment, EditorState, Prec } from '@codemirror/state';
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

// 配色は VS Code の Dark+ / Light+。色は global.css の変数で持ち、ライト・ダークの切り替えに追従する
// （どちらのモードでも、エディタの背景に対して本文・キーワード・文字列・数値・コメントは AA 以上）。
const v = (name: string) => `var(--color-${name})`;

const highlight = HighlightStyle.define([
  { tag: t.keyword, color: v('syn-keyword') },
  { tag: [t.string, t.special(t.string)], color: v('syn-string') },
  { tag: [t.number], color: v('syn-number') },
  { tag: [t.bool, t.null], color: v('syn-keyword') },
  { tag: [t.comment, t.lineComment, t.blockComment], color: v('syn-comment') },
  { tag: [t.typeName, t.standard(t.name)], color: v('syn-type') },
  { tag: [t.operator, t.punctuation], color: v('fg') },
]);

const themeSpec = {
  '&': {
    fontSize: '14px',
    backgroundColor: v('editor'),
    color: v('fg'),
  },
  '&.cm-focused': { outline: 'none' },
  '.cm-scroller': { fontFamily: 'var(--font-mono)', lineHeight: '1.65' },
  '.cm-content': { caretColor: v('ed-caret'), padding: '10px 0' },
  '.cm-cursor, .cm-dropCursor': { borderLeftColor: v('ed-caret'), borderLeftWidth: '2px' },
  '&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection':
    { backgroundColor: v('selection') },
  '.cm-gutters': {
    backgroundColor: v('editor'),
    color: v('syn-linenum'),
    border: 'none',
    borderRight: `1px solid ${v('ed-gutter-border')}`,
  },
  '.cm-lineNumbers .cm-gutterElement': { padding: '0 10px 0 14px' },
  '.cm-activeLine': { backgroundColor: v('ed-active-line') },
  '.cm-activeLineGutter': { backgroundColor: v('ed-active-line'), color: v('ed-active-gutter') },
  '&.cm-focused .cm-matchingBracket': {
    backgroundColor: v('ed-bracket'),
    outline: `1px solid ${v('ed-bracket-outline')}`,
  },
  '.cm-tooltip': {
    backgroundColor: v('ed-tooltip'),
    border: `1px solid ${v('ed-tooltip-border')}`,
    borderRadius: '6px',
    color: v('fg'),
    overflow: 'hidden',
  },
  '.cm-tooltip-autocomplete > ul': { fontFamily: 'var(--font-mono)', fontSize: '13px' },
  '.cm-tooltip-autocomplete ul li[aria-selected]': {
    backgroundColor: v('ed-completion'),
    color: v('ed-completion-fg'),
  },
  '.cm-completionDetail': { color: v('mute') },
  '.cm-completionMatchedText': { color: v('ed-completion-match'), textDecoration: 'none', fontWeight: '700' },
};

/** CodeMirror の明暗の指定（既定のスタイルの選び分けに使われる）。色そのものは CSS 変数が切り替える */
const isDark = () => document.documentElement.dataset.theme !== 'light';
const editorTheme = (dark: boolean) => EditorView.theme(themeSpec, { dark });

export default function SqlEditor({ initialValue, schema, onChange, onRun, onSubmit, ariaLabel }: Props) {
  const host = useRef<HTMLDivElement>(null);
  // 最新のコールバックを参照するための ref（エディタは 1 回だけ作る）
  const cb = useRef({ onChange, onRun, onSubmit });
  cb.current = { onChange, onRun, onSubmit };

  useEffect(() => {
    if (!host.current) return;
    const themeSlot = new Compartment();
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
          themeSlot.of(editorTheme(isDark())),
        ],
      }),
    });
    // ライト・ダークの切り替え（html の data-theme）に合わせて、明暗の指定を差し替える
    const observer = new MutationObserver(() => {
      view.dispatch({ effects: themeSlot.reconfigure(editorTheme(isDark())) });
    });
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => {
      observer.disconnect();
      view.destroy();
    };
    // 初期値とスキーマはマウント時のみ使う
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return <div ref={host} className="editor-host min-h-0 flex-1" />;
}
