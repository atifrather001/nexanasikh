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
import { EditorState, RangeSetBuilder, Prec, type TransactionSpec } from '@codemirror/state';
import { basicSetup } from 'codemirror';
import { highlightSelectionMatches, openSearchPanel } from '@codemirror/search';
import { syntaxHighlighting, HighlightStyle } from '@codemirror/language';
import { undo, redo } from '@codemirror/commands';
import { tags as t } from '@lezer/highlight';
import type { Note, TranslitTarget } from '../types';
import { fontStack } from '../lib/fonts';
import { BIDI_MARKS, resolveDirection } from '../lib/direction';
import { toUnicodeNames } from '../lib/transforms';
import {
  clearFormatting,
  insertCodeBlock,
  insertLink,
  insertRule,
  insertTable,
  toggleHeading,
  toggleInline,
  toggleList,
} from '../lib/mdFormat';
import { setHighlight, withoutHighlightTags, type HighlightColor } from '../lib/highlight';
import { insertNewlineContinueMarkupCommand } from '@codemirror/lang-markdown';
import { isLiteral, liveMarkdown, markdownLanguageSupport, setLiveFormatting } from '../lib/liveMarkdown';
import {
  readPhrase,
  readWord,
  shouldLearn,
  transliterateText,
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
  /** Phone keyboards can insert text, such as a swiped word, without a key press. */
  softKeyboard?: boolean;
}

interface Suggestion {
  word: string;
  start: number;
  end: number;
  candidates: string[];
  /** Space inserts the first candidate; otherwise only Tab or a click does. */
  commit: boolean;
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
  { tag: t.contentSeparator, color: 'var(--syntax-list)' },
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
  /** The rest of the line on each side. */
  before: string;
  after: string;
}

const continueMarkup = insertNewlineContinueMarkupCommand({ nonTightLists: false });

/** Enter inside a list or quote. On an empty item it ends the list. */
function continueList(view: EditorView): boolean {
  const before = view.state.doc.lineAt(view.state.selection.main.head);
  if (!continueMarkup(view)) return false;
  const { doc, selection } = view.state;
  const line = doc.lineAt(selection.main.head);
  // Markdown needs a blank line here, or the next words join the last item.
  if (before.text.trim() && !line.text.trim() && line.number > 1 && line.number === before.number && doc.line(line.number - 1).text.trim()) {
    view.dispatch({ changes: { from: line.from, to: line.to, insert: '\n' }, selection: { anchor: line.from + 1 }, scrollIntoView: true });
  }
  return true;
}

const WORD = "[A-Za-z](?:['’]?[A-Za-z0-9])*";
const WORD_AT_END = new RegExp(`(${WORD})$`);
/** A word just closed by punctuation, **, or </u>. */
const WORD_THEN_MARKS = new RegExp(`(${WORD})((?:</[a-z]+>|[*_~=\"'”’)\\]}.,!?;:،۔؟…])*)$`);

/** The Roman word at the cursor, unless it's part of a link, address or code. */
function getWordAtCursor(view: EditorView, pastMarks = false): WordContext | null {
  const sel = view.state.selection.main;
  if (!sel.empty) return null;
  const line = view.state.doc.lineAt(sel.head);
  const text = line.text.slice(0, sel.head - line.from);
  const match = (pastMarks ? WORD_THEN_MARKS : WORD_AT_END).exec(text);
  if (!match) return null;
  const word = match[1];
  const before = text.slice(0, match.index);
  const token = /\S*$/.exec(before)![0];
  if (/:\/\/|@|^www\./i.test(token) || /[\p{L}\p{N}][.:]$|[/\\<]$|\p{N}$/u.test(before)) return null;
  const from = line.from + match.index;
  const to = from + word.length;
  if (isLiteral(view.state, to)) return null;
  return { word, from, to, before, after: line.text.slice(to - line.from) };
}

const Editor = forwardRef<EditorApi, EditorProps>(
  ({ note, settings, onChange, onDirectionChange, onLearnTransliteration, softKeyboard = false }, ref) => {
    const containerRef = useRef<HTMLDivElement | null>(null);
    const viewRef = useRef<EditorView | null>(null);
    const onChangeRef = useRef(onChange);
    onChangeRef.current = onChange;
    const settingsRef = useRef(settings);
    settingsRef.current = settings;
    const noteRef = useRef(note);
    noteRef.current = note;
    const ignoreRef = useRef(false);
    const createStateRef = useRef<((doc: string) => EditorState) | null>(null);
    const shownNoteRef = useRef<string | undefined>(undefined);
    /** The last word Space converted, so Backspace can bring it back. */
    const convertedRef = useRef<{ from: number; to: number; typed: string; text: string; word: string } | null>(null);
    /** Where a tapped suggestion ended: the next word typed there needs a space first. */
    const tappedRef = useRef<number | null>(null);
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
        withoutHighlightTags(view.state.doc.toString()),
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
      if (!ctx || ctx.word.length < 2) {
        if (suggestionRef.current) updateSuggestion(null);
        return;
      }
      if (dismissedWordRef.current === ctx.word) {
        if (suggestionRef.current) updateSuggestion(null);
        return;
      }
      const target = (tr.target || 'urdu') as TranslitTarget;
      const learned = (s.learnedTransliterations && s.learnedTransliterations[target]) || {};
      const { candidates, commit } = readWord(ctx.word, target, learned, ctx.before, ctx.after);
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
        commit,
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
      if (candidate !== sug.candidates[0] && shouldLearn(sug.word, sug.target)) {
        learnCbRef.current?.(sug.target, sug.word, candidate);
      }
      applyCandidate(view, sug, candidate);
    };

    /** Convert the word just typed, as Space and Enter do. True if it changed. */
    const commitWord = (view: EditorView, separator: string): boolean => {
      const s = settingsRef.current;
      if (!s.transliteration.enabled || !s.transliteration.autoCommit) return false;
      const ctx = getWordAtCursor(view, true);
      if (!ctx) return false;
      if (dismissedWordRef.current === ctx.word) {
        dismissedWordRef.current = null;
        return false;
      }
      const target = (s.transliteration.target || 'urdu') as TranslitTarget;
      const learned = (s.learnedTransliterations && s.learnedTransliterations[target]) || {};
      const sug = suggestionRef.current;
      const chosen = sug && sug.word === ctx.word && sug.start === ctx.from && sug.index > 0 ? sug.candidates[sug.index] : null;
      let from = ctx.from;
      let value = chosen;
      if (chosen) {
        if (shouldLearn(ctx.word, target)) learnCbRef.current?.(target, ctx.word, chosen);
      } else {
        const phrase = readPhrase(ctx.word, target, learned, ctx.before);
        const reading = readWord(ctx.word, target, learned, ctx.before, ctx.after);
        if (phrase) {
          from -= phrase.length;
          value = phrase.value;
        } else if (ctx.before.endsWith('-') || (ctx.word.length < 2 && target !== 'urdu')) return false;
        else if (reading.commit) value = reading.candidates[0];
      }
      if (!value) return false;
      const head = view.state.selection.main.head;
      const marks = view.state.sliceDoc(ctx.to, head);
      const text = value + marks + separator;
      convertedRef.current = {
        from, to: from + text.length, typed: view.state.sliceDoc(from, head), text, word: ctx.word,
      };
      view.dispatch({
        changes: { from, to: head, insert: text },
        selection: { anchor: from + text.length },
        userEvent: 'input.type',
        scrollIntoView: true,
      });
      updateSuggestion(null);
      return true;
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

      const apply = (spec: TransactionSpec) => {
        view.dispatch({ ...spec, userEvent: 'input', scrollIntoView: true });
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
        apply(toggleHeading(state, Number(headingMatch[1])));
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

      if (action.startsWith('format.highlight.')) {
        const color = action.slice('format.highlight.'.length);
        apply(setHighlight(state, color === 'none' ? null : (color as HighlightColor)));
        return;
      }

      switch (action) {
        case 'format.bold':
          return apply(toggleInline(state, '**'));
        case 'format.italic':
          return apply(toggleInline(state, '*'));
        case 'format.underline':
          return apply(toggleInline(state, '<u>', '</u>'));
        case 'format.strikethrough':
          return apply(toggleInline(state, '~~'));
        case 'format.highlight':
          return apply(setHighlight(state, 'theme'));
        case 'format.inlineCode':
          return apply(toggleInline(state, '`'));
        case 'format.clear':
          return apply(clearFormatting(state));
        case 'format.codeBlock':
        case 'insert.codeBlock':
          return apply(insertCodeBlock(state));
        case 'format.link':
        case 'insert.link':
          return apply(insertLink(state, false));
        case 'format.image':
        case 'insert.image':
          return apply(insertLink(state, true));
        case 'format.blockquote':
          return apply(toggleList(state, 'quote'));
        case 'format.bulletList':
          return apply(toggleList(state, 'bullet'));
        case 'format.numberedList':
          return apply(toggleList(state, 'number'));
        case 'format.taskList':
          return apply(toggleList(state, 'task'));
        case 'format.table':
          return apply(insertTable(state, containerRef.current?.dir === 'rtl' ? 'کالم' : 'Column'));
        case 'format.hr':
          return apply(insertRule(state));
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
            run: (view) => !softKeyboard && commitWord(view, ' '),
          },
          {
            // Straight after a conversion, bring back what was typed.
            key: 'Backspace',
            run: (view) => {
              const last = convertedRef.current;
              const sel = view.state.selection.main;
              if (!last || !sel.empty || sel.head !== last.to || view.state.sliceDoc(last.from, last.to) !== last.text) return false;
              convertedRef.current = null;
              dismissedWordRef.current = last.word;
              view.dispatch({
                changes: { from: last.from, to: last.to, insert: last.typed },
                selection: { anchor: last.from + last.typed.length },
                userEvent: 'input.type',
              });
              return true;
            },
          },
          // These would change the selection before the app's own shortcut
          // (italic, underline) sees it.
          { key: 'Mod-i', run: () => true },
          { key: 'Mod-u', run: () => true },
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
              const sug = suggestionRef.current;
              if (sug && (sug.index > 0 || !settingsRef.current.transliteration.autoCommit)) {
                acceptFromSuggestion(view);
                return true;
              }
              // Convert the word, then let Enter start the new line.
              commitWord(view, '');
              convertedRef.current = null;
              updateSuggestion(null);
              // An empty list item ends the list rather than spacing it out.
              return continueList(view);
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

      const createState = (doc: string) => EditorState.create({
        doc,
        extensions: [
          basicSetup,
          markdownLanguageSupport(),
          liveMarkdown,
          EditorView.lineWrapping,
          highlightSelectionMatches(),
          syntaxHighlighting(highlightStyle),
          diacriticPlugin,
          translitKeymap,
          softKeyboard ? EditorView.inputHandler.of((view, from, to, text) => {
            if (from === to && from === tappedRef.current && /^[\p{L}\p{N}]/u.test(text)) {
              view.dispatch({
                changes: { from, insert: ` ${text}` },
                selection: { anchor: from + text.length + 1 },
                userEvent: 'input.type',
                scrollIntoView: true,
              });
              return true;
            }
            if (from !== to || from !== view.state.selection.main.head || !/^[ \u00a0]/.test(text)) return false;
            if (!commitWord(view, ` ${text.slice(1)}`)) return false;
            if (text.length > 1) {
              // A swiped word came with the space: Backspace belongs to it now.
              convertedRef.current = null;
              computeSuggestion(view);
            }
            return true;
          }) : [],
          EditorView.updateListener.of((update) => {
            if (update.docChanged || update.selectionSet) tappedRef.current = null;
            if (update.docChanged && !ignoreRef.current) {
              onChangeRef.current(update.state.doc.toString());
            }
            // Suggest while typing, not when the cursor merely moves past a word.
            if (update.docChanged) {
              // First, as computeSuggestion measures where the cursor is.
              applyDirection(update.view);
              if (!ignoreRef.current) computeSuggestion(update.view);
            } else if (update.selectionSet && suggestionRef.current) updateSuggestion(null);
          }),
        ],
      });
      createStateRef.current = createState;
      const view = new EditorView({ state: createState(initial), parent: containerRef.current });
      viewRef.current = view;
      shownNoteRef.current = noteRef.current?.id;
      view.dispatch({ effects: setLiveFormatting.of(settingsRef.current.liveFormatting !== false) });
      applyDirection(view);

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
      if (shownNoteRef.current !== note?.id && createStateRef.current) {
        // A fresh state, so Undo can't bring the previous note's text into this one.
        shownNoteRef.current = note?.id;
        view.setState(createStateRef.current(content));
        view.dispatch({ effects: setLiveFormatting.of(settingsRef.current.liveFormatting !== false) });
        convertedRef.current = null;
        dismissedWordRef.current = null;
        updateSuggestion(null);
      } else if (current !== content) {
        ignoreRef.current = true;
        const head = view.state.selection.main.head;
        view.dispatch({
          changes: { from: 0, to: current.length, insert: content },
          selection: { anchor: Math.min(head, content.length) },
        });
        ignoreRef.current = false;
        updateSuggestion(null);
      }
      applyDirection(view);
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [note?.id, note?.content, settings.writingDirection]);

    useEffect(() => {
      updateSuggestion(null);
    }, [settings.transliteration]);

    useEffect(() => {
      viewRef.current?.dispatch({ effects: setLiveFormatting.of(settings.liveFormatting !== false) });
    }, [settings.liveFormatting]);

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
              '--word-bottom': `${suggestion.top}px`,
            } as React.CSSProperties}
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
                  if (!view) return;
                  acceptFromSuggestion(view, index);
                  if (softKeyboard) tappedRef.current = view.state.selection.main.head;
                }}
              >
                <span dir="auto">{cand}</span>
                <span className="translit-hint">{index === 0 ? 'Tab' : `${index + 1}`}</span>
              </button>
            ))}
            <div className="translit-footer">
              <span>↑↓</span>
              <span>Tab insert</span>
              <span>{suggestion.commit || suggestion.index > 0 ? 'Space writes it' : 'Space keeps English'}</span>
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
