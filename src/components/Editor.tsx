import React, {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import {
  EditorView,
  keymap,
  Decoration,
  ViewPlugin,
  type DecorationSet,
  type ViewUpdate,
} from '@codemirror/view';
import { RangeSetBuilder, Prec } from '@codemirror/state';
import { basicSetup } from 'codemirror';
import { markdown } from '@codemirror/lang-markdown';
import { highlightSelectionMatches, openSearchPanel } from '@codemirror/search';
import { syntaxHighlighting, HighlightStyle } from '@codemirror/language';
import { undo, redo } from '@codemirror/commands';
import { tags as t } from '@lezer/highlight';
import type { Note, TranslitTarget } from '../types';
import { fontStack } from '../lib/fonts';
import { BIDI_MARKS, resolveDirection } from '../lib/direction';
import { toUnicodeNames } from '../lib/transforms';
import {
  transliterateText,
  transliterateWord,
  toLatin,
  stripDiacritics,
  toHtmlEntities,
  TRANSLIT_TARGETS,
} from '../lib/transliterate';

export interface EditorApi {
  focus: () => void;
  insertText: (text: string) => void;
  replaceSelection: (text: string) => void;
  transliterateSelection: () => void;
  undo: () => void;
  redo: () => void;
  find: () => void;
  setDirection: (direction: 'ltr' | 'rtl') => void;
  run: (action: string) => void;
}

interface EditorProps {
  note: Note | null;
  settings: any;
  onChange: (content: string, title?: string) => void;
  onDirectionChange?: (direction: 'ltr' | 'rtl') => void;
  onLearnTransliteration?: (target: TranslitTarget, word: string, candidate: string) => void;
}

interface Suggestion {
  word: string;
  start: number;
  end: number;
  candidates: string[];
  index: number;
  left: number;
  top: number;
  target: TranslitTarget;
}

const highlightStyle = HighlightStyle.define([
  { tag: [t.heading, t.heading1, t.heading2, t.heading3, t.heading4, t.heading5, t.heading6], color: 'var(--syntax-heading)', fontWeight: '700' },
  { tag: t.strong, color: 'var(--syntax-strong)', fontWeight: '700' },
  { tag: t.emphasis, color: 'var(--syntax-emph)', fontStyle: 'italic' },
  { tag: [t.link, t.url], color: 'var(--syntax-link)', textDecoration: 'underline' },
  { tag: t.monospace, color: 'var(--syntax-code)' },
  { tag: t.quote, color: 'var(--syntax-quote)' },
  { tag: [t.list, t.contentSeparator], color: 'var(--syntax-list)' },
  { tag: t.strikethrough, textDecoration: 'line-through' },
  { tag: t.meta, color: 'var(--text-faint)' },
]);

function isDiacritic(code: number): boolean {
  return (
    (code >= 0x0610 && code <= 0x061a) ||
    (code >= 0x064b && code <= 0x065f) ||
    code === 0x0670 ||
    (code >= 0x06d6 && code <= 0x06ed) ||
    (code >= 0x08d3 && code <= 0x08ff)
  );
}

function buildDiacriticDecorations(view: EditorView): DecorationSet {
  const builder = new RangeSetBuilder<Decoration>();
  for (const { from, to } of view.visibleRanges) {
    const text = view.state.sliceDoc(from, to);
    for (let i = 0; i < text.length; i += 1) {
      if (isDiacritic(text.charCodeAt(i))) {
        builder.add(from + i, from + i + 1, Decoration.mark({ class: 'cm-diacritic' }));
      }
    }
  }
  return builder.finish();
}

const diacriticPlugin = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet;
    constructor(view: EditorView) {
      this.decorations = buildDiacriticDecorations(view);
    }
    update(update: ViewUpdate) {
      if (update.docChanged || update.viewportChanged) {
        this.decorations = buildDiacriticDecorations(update.view);
      }
    }
  },
  { decorations: (v) => v.decorations },
);

interface WordContext {
  word: string;
  from: number;
  to: number;
}

function getWordAtCursor(view: EditorView): WordContext | null {
  const sel = view.state.selection.main;
  if (!sel.empty) return null;
  const pos = sel.head;
  const line = view.state.doc.lineAt(pos);
  const before = line.text.slice(0, pos - line.from);
  const match = /([A-Za-z][A-Za-z'0-9]*)$/.exec(before);
  if (!match) return null;
  const word = match[1];
  if (word.length < 2) return null;
  return { word, from: pos - word.length, to: pos };
}

const Editor = forwardRef<EditorApi, EditorProps>(
  ({ note, settings, onChange, onDirectionChange, onLearnTransliteration }, ref) => {
    const containerRef = useRef<HTMLDivElement | null>(null);
    const viewRef = useRef<EditorView | null>(null);
    const onChangeRef = useRef(onChange);
    onChangeRef.current = onChange;
    const settingsRef = useRef(settings);
    settingsRef.current = settings;
    const noteRef = useRef(note);
    noteRef.current = note;
    const ignoreRef = useRef(false);
    const dismissedWordRef = useRef<string | null>(null);
    const suggestionRef = useRef<Suggestion | null>(null);
    const [suggestion, setSuggestionState] = useState<Suggestion | null>(null);
    const [, forceRender] = useState(0);
    const directionCbRef = useRef(onDirectionChange);
    directionCbRef.current = onDirectionChange;
    const learnCbRef = useRef(onLearnTransliteration);
    learnCbRef.current = onLearnTransliteration;

    const updateSuggestion = (value: Suggestion | null) => {
      suggestionRef.current = value;
      setSuggestionState(value);
    };

    const applyDirection = (view: EditorView) => {
      const dir = resolveDirection(
        view.state.doc.toString(),
        settingsRef.current.writingDirection,
      );
      if (containerRef.current) containerRef.current.dir = dir;
      if (directionCbRef.current) directionCbRef.current(dir);
    };

    const computeSuggestion = (view: EditorView) => {
      const s = settingsRef.current;
      const tr = s.transliteration || {};
      if (!tr.enabled || !tr.showSuggestions) {
        if (suggestionRef.current) updateSuggestion(null);
        return;
      }
      const ctx = getWordAtCursor(view);
      if (!ctx) {
        if (suggestionRef.current) updateSuggestion(null);
        return;
      }
      if (dismissedWordRef.current === ctx.word) {
        if (suggestionRef.current) updateSuggestion(null);
        return;
      }
      const target = (tr.target || 'urdu') as TranslitTarget;
      const learned = (s.learnedTransliterations && s.learnedTransliterations[target]) || {};
      const candidates = transliterateWord(ctx.word, target, learned, 8);
      if (candidates.length === 0) {
        if (suggestionRef.current) updateSuggestion(null);
        return;
      }
      let coords: { left: number; bottom: number } | null = null;
      try {
        coords = view.coordsAtPos(ctx.to);
      } catch {
        coords = null;
      }
      const prev = suggestionRef.current;
      if (prev && prev.word === ctx.word && prev.start === ctx.from && prev.end === ctx.to) {
        // Same word: keep current highlighted index, just refresh coordinates.
        const next = { ...prev, left: coords?.left ?? prev.left, top: (coords?.bottom ?? prev.top) + 6 };
        suggestionRef.current = next;
        return;
      }
      const next: Suggestion = {
        word: ctx.word,
        start: ctx.from,
        end: ctx.to,
        candidates,
        index: 0,
        left: coords?.left ?? 100,
        top: (coords?.bottom ?? 100) + 6,
        target,
      };
      suggestionRef.current = next;
      setSuggestionState(next);
    };

    const applyCandidate = (view: EditorView, sug: Suggestion, candidate: string) => {
      view.dispatch({
        changes: { from: sug.start, to: sug.end, insert: candidate },
        selection: { anchor: sug.start + candidate.length },
      });
      updateSuggestion(null);
      dismissedWordRef.current = null;
      view.focus();
    };

    const acceptFromSuggestion = (view: EditorView, index?: number) => {
      const sug = suggestionRef.current;
      if (!sug) return;
      const idx = typeof index === 'number' ? index : sug.index;
      const candidate = sug.candidates[idx] ?? sug.candidates[0];
      if (candidate !== sug.candidates[0]) {
        learnCbRef.current?.(sug.target, sug.word, candidate);
      }
      applyCandidate(view, sug, candidate);
    };

    const transliterateSelection = () => {
      const view = viewRef.current;
      if (!view) return;
      const s = settingsRef.current;
      const target = (s.transliteration.target || 'urdu') as TranslitTarget;
      const learned = (s.learnedTransliterations && s.learnedTransliterations[target]) || {};
      const sel = view.state.selection.main;
      let from = sel.from;
      let to = sel.to;
      if (from === to) {
        const ctx = getWordAtCursor(view);
        if (!ctx) return;
        from = ctx.from;
        to = ctx.to;
      }
      const text = view.state.sliceDoc(from, to);
      const out = transliterateText(text, target, learned);
      if (out === text) return;
      view.dispatch({
        changes: { from, to, insert: out },
        selection: { anchor: from + out.length },
      });
      view.focus();
    };

    const runAction = (action: string) => {
      const view = viewRef.current;
      if (!view) return;
      const state = view.state;
      const sel = state.selection.main;
      const selected = state.sliceDoc(sel.from, sel.to);

      const wrapToggle = (marker: string) => {
        if (selected.startsWith(marker) && selected.endsWith(marker) && selected.length >= marker.length * 2) {
          const inner = selected.slice(marker.length, selected.length - marker.length);
          view.dispatch({
            changes: { from: sel.from, to: sel.to, insert: inner },
            selection: { anchor: sel.from, head: sel.from + inner.length },
          });
        } else {
          const insertText = `${marker}${selected}${marker}`;
          view.dispatch({
            changes: { from: sel.from, to: sel.to, insert: insertText },
            selection: { anchor: sel.from + marker.length, head: sel.from + marker.length + selected.length },
          });
        }
        view.focus();
      };

      const prefixLine = (prefix: string, togglePrefix?: RegExp) => {
        const line = state.doc.lineAt(sel.from);
        const existing = togglePrefix ? togglePrefix.exec(line.text) : null;
        const text = existing ? line.text.slice(existing[0].length) : line.text;
        const insertText = existing ? text : prefix + text;
        view.dispatch({
          changes: { from: line.from, to: line.to, insert: insertText },
          selection: { anchor: line.from + insertText.length },
        });
        view.focus();
      };

      const applyTransform = (fn: (input: string) => string) => {
        const from = sel.empty ? 0 : sel.from;
        const to = sel.empty ? state.doc.length : sel.to;
        const input = state.sliceDoc(from, to);
        const output = fn(input);
        if (output === input) return;
        view.dispatch({
          changes: { from, to, insert: output },
          selection: { anchor: from + output.length },
        });
        view.focus();
      };

      const headingMatch = /^format\.heading([1-6])$/.exec(action);
      if (headingMatch) {
        const level = Number(headingMatch[1]);
        const line = state.doc.lineAt(sel.from);
        const stripped = line.text.replace(/^#{1,6}\s+/, '');
        const insertText = `${'#'.repeat(level)} ${stripped}`;
        view.dispatch({
          changes: { from: line.from, to: line.to, insert: insertText },
          selection: { anchor: line.from + insertText.length },
        });
        view.focus();
        return;
      }

      if (action.startsWith('insert.') && action.slice('insert.'.length) in BIDI_MARKS) {
        const mark = BIDI_MARKS[action.slice('insert.'.length) as keyof typeof BIDI_MARKS];
        view.dispatch({
          changes: { from: sel.from, to: sel.to, insert: mark },
          selection: { anchor: sel.from + mark.length },
        });
        view.focus();
        return;
      }

      switch (action) {
        case 'format.bold':
          wrapToggle('**');
          return;
        case 'format.italic':
          wrapToggle('*');
          return;
        case 'format.inlineCode':
          wrapToggle('`');
          return;
        case 'format.codeBlock': {
          const body = selected || '';
          const insertText = `\`\`\`\n${body}\n\`\`\``;
          view.dispatch({
            changes: { from: sel.from, to: sel.to, insert: insertText },
            selection: { anchor: sel.from + 4, head: sel.from + 4 + body.length },
          });
          view.focus();
          return;
        }
        case 'format.link':
        case 'insert.link': {
          const label = selected || 'text';
          const insertText = `[${label}](url)`;
          view.dispatch({
            changes: { from: sel.from, to: sel.to, insert: insertText },
            selection: {
              anchor: sel.from + label.length + 3,
              head: sel.from + label.length + 6,
            },
          });
          view.focus();
          return;
        }
        case 'format.image':
        case 'insert.image': {
          const alt = selected || 'alt text';
          const insertText = `![${alt}](url)`;
          view.dispatch({
            changes: { from: sel.from, to: sel.to, insert: insertText },
            selection: {
              anchor: sel.from + alt.length + 4,
              head: sel.from + alt.length + 7,
            },
          });
          view.focus();
          return;
        }
        case 'format.blockquote':
          prefixLine('> ', /^>\s/);
          return;
        case 'format.bulletList':
          prefixLine('- ', /^[-*+]\s/);
          return;
        case 'format.numberedList':
          prefixLine('1. ', /^\d+\.\s/);
          return;
        case 'format.hr':
          view.dispatch({
            changes: { from: sel.from, to: sel.to, insert: '\n\n---\n\n' },
            selection: { anchor: sel.from + 9 },
          });
          view.focus();
          return;
        case 'insert.lineBreak':
          view.dispatch({
            changes: { from: sel.from, to: sel.to, insert: '  \n' },
            selection: { anchor: sel.from + 3 },
          });
          view.focus();
          return;
        case 'transform.htmlEntities':
          applyTransform(toHtmlEntities);
          return;
        case 'transform.unicodeNames':
          applyTransform(toUnicodeNames);
          return;
        case 'transform.stripDiacritics':
          applyTransform(stripDiacritics);
          return;
        case 'transform.latinToUrdu':
          applyTransform((t) => transliterateText(t, 'urdu', settingsRef.current.learnedTransliterations?.urdu || {}));
          return;
        case 'transform.latinToArabic':
          applyTransform((t) => transliterateText(t, 'arabic', settingsRef.current.learnedTransliterations?.arabic || {}));
          return;
        case 'transform.latinToHebrew':
          applyTransform((t) => transliterateText(t, 'hebrew', settingsRef.current.learnedTransliterations?.hebrew || {}));
          return;
        case 'transform.toLatin':
          applyTransform(toLatin);
          return;
        default:
          return;
      }
    };

    useImperativeHandle(ref, () => ({
      focus: () => viewRef.current?.focus(),
      insertText: (text: string) => {
        const view = viewRef.current;
        if (!view) return;
        const { from, to } = view.state.selection.main;
        view.dispatch({
          changes: { from, to, insert: text },
          selection: { anchor: from + text.length },
        });
        view.focus();
      },
      replaceSelection: (text: string) => {
        const view = viewRef.current;
        if (!view) return;
        const { from, to } = view.state.selection.main;
        view.dispatch({
          changes: { from, to, insert: text },
          selection: { anchor: from + text.length },
        });
        view.focus();
      },
      transliterateSelection,
      undo: () => {
        if (viewRef.current) undo(viewRef.current);
      },
      redo: () => {
        if (viewRef.current) redo(viewRef.current);
      },
      find: () => {
        if (viewRef.current) {
          viewRef.current.focus();
          openSearchPanel(viewRef.current);
        }
      },
      setDirection: (direction: 'ltr' | 'rtl') => {
        if (containerRef.current) containerRef.current.dir = direction;
      },
      run: runAction,
    }));

    // Create the editor once; never recreate per keystroke / per note-object update.
    useEffect(() => {
      if (!containerRef.current) return;
      const initial = noteRef.current ? noteRef.current.content || '' : '';

      const translitKeymap = Prec.highest(
        keymap.of([
          {
            key: 'Space',
            run: (view) => {
              const s = settingsRef.current;
              if (!s.transliteration.enabled || !s.transliteration.autoCommit) return false;
              const ctx = getWordAtCursor(view);
              if (!ctx) return false;
              if (dismissedWordRef.current === ctx.word) return false;
              const target = (s.transliteration.target || 'urdu') as TranslitTarget;
              const learned =
                (s.learnedTransliterations && s.learnedTransliterations[target]) || {};
              const candidates = transliterateWord(ctx.word, target, learned, 8);
              if (!candidates.length) return false;
              const sug = suggestionRef.current;
              const candidate =
                sug && sug.word === ctx.word
                  ? sug.candidates[sug.index] ?? candidates[0]
                  : candidates[0];
              if (candidate !== candidates[0]) {
                learnCbRef.current?.(target, ctx.word, candidate);
              }
              view.dispatch({
                changes: { from: ctx.from, to: ctx.to, insert: `${candidate} ` },
                selection: { anchor: ctx.from + candidate.length + 1 },
              });
              updateSuggestion(null);
              return true;
            },
          },
          {
            key: 'Tab',
            run: (view) => {
              if (!suggestionRef.current) return false;
              acceptFromSuggestion(view);
              return true;
            },
          },
          {
            key: 'Enter',
            run: (view) => {
              if (!suggestionRef.current) return false;
              acceptFromSuggestion(view);
              return true;
            },
          },
          {
            key: 'ArrowDown',
            run: () => {
              const sug = suggestionRef.current;
              if (!sug) return false;
              const next = { ...sug, index: (sug.index + 1) % sug.candidates.length };
              suggestionRef.current = next;
              setSuggestionState(next);
              return true;
            },
          },
          {
            key: 'ArrowUp',
            run: () => {
              const sug = suggestionRef.current;
              if (!sug) return false;
              const next = {
                ...sug,
                index: (sug.index - 1 + sug.candidates.length) % sug.candidates.length,
              };
              suggestionRef.current = next;
              setSuggestionState(next);
              return true;
            },
          },
          {
            key: 'Escape',
            run: () => {
              const sug = suggestionRef.current;
              if (!sug) return false;
              dismissedWordRef.current = sug.word;
              updateSuggestion(null);
              return true;
            },
          },
        ]),
      );

      const view = new EditorView({
        doc: initial,
        parent: containerRef.current,
        extensions: [
          basicSetup,
          markdown(),
          EditorView.lineWrapping,
          highlightSelectionMatches(),
          syntaxHighlighting(highlightStyle),
          diacriticPlugin,
          translitKeymap,
          EditorView.updateListener.of((update) => {
            if (update.docChanged && !ignoreRef.current) {
              onChangeRef.current(update.state.doc.toString());
            }
            if (update.docChanged || update.selectionSet) {
              const prevSel = update.startState.selection.main;
              const nextSel = update.state.selection.main;
              if (!nextSel.empty || nextSel.head !== prevSel.head) {
                // word left behind; dismiss state resets when word changes in computeSuggestion
              }
              computeSuggestion(update.view);
              applyDirection(update.view);
            }
          }),
        ],
      });
      viewRef.current = view;
      applyDirection(view);
      computeSuggestion(view);

      return () => {
        view.destroy();
        viewRef.current = null;
      };
    }, []);

    // Keep editor document in sync with externally changed content / note switches.
    useEffect(() => {
      const view = viewRef.current;
      if (!view) return;
      const content = note ? note.content || '' : '';
      const current = view.state.doc.toString();
      if (current !== content) {
        ignoreRef.current = true;
        const head = view.state.selection.main.head;
        view.dispatch({
          changes: { from: 0, to: current.length, insert: content },
          selection: { anchor: Math.min(head, content.length) },
        });
        ignoreRef.current = false;
      }
      applyDirection(view);
      computeSuggestion(view);
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [note?.id, note?.content, settings.writingDirection, settings.transliteration]);

    // Recompute direction/suggestion when any transliteration setting changes.
    useEffect(() => {
      const view = viewRef.current;
      if (!view) return;
      applyDirection(view);
      computeSuggestion(view);
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [settings.transliteration, settings.writingDirection]);

    useEffect(() => {
      const onResize = () => forceRender((n) => n + 1);
      window.addEventListener('resize', onResize);
      return () => window.removeEventListener('resize', onResize);
    }, []);

    const responsiveScale = settings.responsiveTextSizing
      ? Math.min(1.15, Math.max(0.85, window.innerWidth / 1440))
      : 1;
    const fontSize = Math.round((settings.fontSize || 19) * responsiveScale * 10) / 10;
    const stack = fontStack(settings.editorFont || 'Noto Naskh Arabic', settings.fallbackFont || 'Noto Serif');

    const styleVars = {
      '--editor-font-size': `${fontSize}px`,
      '--editor-line-height': String(settings.lineHeight || 1.75),
      '--editor-ligatures': settings.ligatures ? 'normal' : 'none',
      '--editor-kerning': settings.kerning ? 'normal' : 'none',
      fontFamily: stack,
    } as React.CSSProperties;

    const targetInfo = TRANSLIT_TARGETS.find((x) => x.id === suggestion?.target);

    return (
      <>
        <div
          ref={containerRef}
          className={`editor-wrapper${settings.highlightDiacritics ? '' : ' diacritics-off'}`}
          style={styleVars}
        />
        {suggestion && (
          <div
            className="translit-popover"
            style={{
              position: 'fixed',
              left: Math.min(suggestion.left, Math.max(12, window.innerWidth - 300)),
              top: Math.min(suggestion.top, Math.max(12, window.innerHeight - 260)),
            }}
          >
            <div className="translit-title">
              {targetInfo ? `${targetInfo.label} (${targetInfo.short})` : 'Transliteration'} · {suggestion.word}
            </div>
            {suggestion.candidates.map((cand, index) => (
              <button
                key={`${cand}-${index}`}
                className={`translit-option${index === suggestion.index ? ' active' : ''}`}
                onMouseDown={(e) => {
                  e.preventDefault();
                  const view = viewRef.current;
                  if (view) acceptFromSuggestion(view, index);
                }}
              >
                <span dir="auto">{cand}</span>
                <span className="translit-hint">{index === 0 ? 'Tab / Enter' : `${index + 1}`}</span>
              </button>
            ))}
            <div className="translit-footer">
              <span>↑↓</span>
              <span>Tab insert</span>
              <span>Space writes #1</span>
              <span>Esc dismiss</span>
            </div>
          </div>
        )}
      </>
    );
  },
);

Editor.displayName = 'Editor';

export default Editor;
