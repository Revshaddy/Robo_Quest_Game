import { autocompletion, closeBrackets, closeBracketsKeymap, completionKeymap, type CompletionContext } from '@codemirror/autocomplete';
import { defaultKeymap, history, historyKeymap, indentWithTab, undo } from '@codemirror/commands';
import { python } from '@codemirror/lang-python';
import { bracketMatching, HighlightStyle, indentOnInput, indentUnit, syntaxHighlighting } from '@codemirror/language';
import { Compartment, EditorState, StateEffect, StateField } from '@codemirror/state';
import { Decoration, EditorView, highlightActiveLine, keymap, lineNumbers, type DecorationSet } from '@codemirror/view';
import { tags } from '@lezer/highlight';
import { useEffect, useImperativeHandle, useRef, type Ref } from 'react';
import { t } from '../i18n';
import { signature } from './commands';

export interface PythonHandle {
  mark(line: number | null, kind?: 'running' | 'problem'): void;
  insert(text: string): void;
  undo(): void;
}
interface Props {
  ref: Ref<PythonHandle>;
  text: string;
  label: string;
  /** leave out for a view that cannot be edited */
  onChange?: (text: string) => void;
  commands?: readonly string[];
}

// Colors on white, all with at least 4.5:1 contrast.
const colors = HighlightStyle.define([
  { tag: [tags.keyword, tags.controlKeyword, tags.operatorKeyword, tags.definitionKeyword], color: '#8a1c7c', fontWeight: '700' },
  { tag: [tags.number, tags.bool, tags.null], color: '#a33c00' },
  { tag: tags.string, color: '#1b6b3a' },
  { tag: tags.comment, color: '#56658a', fontStyle: 'italic' },
  { tag: [tags.function(tags.variableName), tags.function(tags.propertyName), tags.propertyName], color: '#0c4890' },
]);
const setMark = StateEffect.define<{ line: number; kind: string } | null>();
const marks = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(old, tr) {
    let now = tr.docChanged ? Decoration.none : old;
    for (const e of tr.effects) {
      if (!e.is(setMark)) continue;
      const line = e.value && Math.min(e.value.line, tr.state.doc.lines);
      now = line ? Decoration.set([Decoration.line({ class: `cm-${e.value!.kind}` }).range(tr.state.doc.line(line).from)]) : Decoration.none;
    }
    return now;
  },
  provide: (f) => EditorView.decorations.from(f),
});

export function PythonEditor({ ref, text, label, onChange, commands = [] }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView | null>(null);
  const change = useRef(onChange);
  change.current = onChange;
  const fixed = !onChange;

  useEffect(() => {
    const complete = (c: CompletionContext) => {
      const word = c.matchBefore(/robot\.\w*/);
      if (!word) return null;
      return { from: word.from + 6, options: commands.map((name) => ({ label: name, detail: signature(name).slice(name.length), apply: signature(name), type: 'method' })) };
    };
    const v = new EditorView({
      parent: host.current!,
      state: EditorState.create({
        doc: text,
        extensions: [
          lineNumbers(), python(), syntaxHighlighting(colors), marks, EditorView.lineWrapping,
          EditorView.contentAttributes.of({ 'aria-label': label, tabindex: '0' }),
          new Compartment().of(
            fixed
              ? [EditorState.readOnly.of(true), EditorView.editable.of(false)]
              : [
                  history(), indentOnInput(), indentUnit.of('    '), bracketMatching(), closeBrackets(), highlightActiveLine(), autocompletion({ override: [complete] }),
                  keymap.of([...closeBracketsKeymap, ...completionKeymap, ...defaultKeymap, ...historyKeymap, indentWithTab]),
                  EditorView.updateListener.of((u) => u.docChanged && change.current?.(u.state.doc.toString())),
                ],
          ),
        ],
      }),
    });
    view.current = v;
    return () => v.destroy();
    // The editor keeps its own text; `text` is only the beginning, except in the fixed view below.
  }, []);

  useEffect(() => {
    const v = view.current;
    if (fixed && v && v.state.doc.toString() !== text) v.dispatch({ changes: { from: 0, to: v.state.doc.length, insert: text } });
  }, [fixed, text]);

  useImperativeHandle(ref, () => ({
    mark(line, kind = 'running') {
      const v = view.current;
      if (!v) return;
      const at = line && v.state.doc.line(Math.min(line, v.state.doc.lines)).from;
      v.dispatch({ effects: [setMark.of(line ? { line, kind } : null), ...(at !== null ? [EditorView.scrollIntoView(at)] : [])] });
    },
    /** Puts a command on its own line below an existing one, or where the cursor is. */
    insert(code) {
      const v = view.current!;
      const { head } = v.state.selection.main;
      const line = v.state.doc.lineAt(head);
      const indent = /^\s*/.exec(line.text)![0] + (/:\s*$/.test(line.text) ? '    ' : '');
      const whole = head === line.to && line.text.trim() && !/[=(<>+\-,]\s*$|\b(while|if|and|or|not|return|elif)\s*$/.test(line.text);
      const insert = whole ? `\n${indent}${code}` : code;
      v.dispatch({ changes: { from: head, insert }, selection: { anchor: head + insert.length }, scrollIntoView: true, userEvent: 'input' });
      v.focus();
    },
    undo: () => view.current && undo(view.current),
  }));
  return <div ref={host} className={`python ${fixed ? 'fixed' : ''}`} title={fixed ? t('course.pythonView') : undefined} />;
}
