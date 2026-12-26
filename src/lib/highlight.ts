/**
 * Highlights. ==text== takes the theme's colour. Other colours use the HTML
 * <mark> tag, so any version of the app, and other Markdown apps, still show
 * the text as highlighted.
 */
import { ChangeSet, type EditorState, type TransactionSpec } from '@codemirror/state';
import { toggleInline } from './mdFormat';

export const HIGHLIGHT_COLORS = ['yellow', 'green', 'blue', 'pink'] as const;
/** 'theme' is ==text==. */
export type HighlightColor = 'theme' | (typeof HIGHLIGHT_COLORS)[number];

export interface HighlightSpan {
  color: HighlightColor;
  from: number;
  to: number;
  open: number;
  close: number;
}

/** Leaves tags out of text whose letters are being counted or shown. */
export const withoutHighlightTags = (text: string) => text.replace(/<\/?mark(?:\s[^>]*)?>/gi, '');

export function highlightTags(color: HighlightColor): [string, string] {
  return color === 'theme' ? ['==', '=='] : [`<mark class="hl-${color}">`, '</mark>'];
}

/** The <mark> highlights in one line of text; `offset` is where the line starts. */
export function markSpans(text: string, offset = 0): HighlightSpan[] {
  return [...text.matchAll(/(<mark(?:\s+class="hl-([a-z]+)")?>)(.*?)<\/mark>/gi)].map((match) => ({
    color: HIGHLIGHT_COLORS.find((name) => name === match[2]) ?? 'theme',
    from: offset + match.index,
    to: offset + match.index + match[0].length,
    open: match[1].length,
    close: 7,
  }));
}

function allSpans(text: string, offset: number): HighlightSpan[] {
  const marks = markSpans(text, offset);
  const equals = [...text.matchAll(/(?<!=)==(?=[^\s=])(.*?[^\s=])==(?!=)/g)].map((match) => ({
    color: 'theme' as const, from: offset + match.index, to: offset + match.index + match[0].length, open: 2, close: 2,
  }));
  return [...marks, ...equals.filter((e) => !marks.some((m) => e.from < m.to && e.to > m.from))].sort((a, b) => a.from - b.from);
}

/**
 * Highlight the selection, or the word at the cursor. Inside a highlight this
 * changes its colour; the colour it already has, or null, takes it off.
 */
export function setHighlight(state: EditorState, color: HighlightColor | null): TransactionSpec {
  const sel = state.selection.main;
  const { from, to } = (sel.empty && state.wordAt(sel.head)) || sel;
  const spans: HighlightSpan[] = [];
  for (let n = state.doc.lineAt(from).number; n <= state.doc.lineAt(to).number; n += 1) {
    const line = state.doc.line(n);
    spans.push(...allSpans(line.text, line.from).filter((s) => (from === to ? s.from < from && s.to > to : s.from < to && s.to > from)));
  }
  const replaceTags = (list: HighlightSpan[], open: string, close: string) => state.changes(list.flatMap((s) => [
    { from: s.from, to: s.from + s.open, insert: open },
    { from: s.to - s.close, to: s.to, insert: close },
  ]));
  const finish = (changes: ChangeSet): TransactionSpec => ({
    changes,
    selection: { anchor: changes.mapPos(sel.anchor, sel.anchor > sel.head ? -1 : 1), head: changes.mapPos(sel.head, sel.head > sel.anchor ? -1 : 1) },
  });

  const [only] = spans;
  if (color && spans.length === 1 && only.from <= from && only.to >= to && only.color !== color) {
    return finish(replaceTags(spans, ...highlightTags(color)));
  }
  const cleared = replaceTags(spans, '', '');
  if (!color || (spans.length === 1 && only.from <= from && only.to >= to)) return finish(cleared);
  // Highlights can't sit inside one another, so take the old ones off first.
  const plain = state.update(finish(cleared)).state;
  const wrap = plain.update(toggleInline(plain, ...highlightTags(color)));
  return { changes: cleared.compose(wrap.changes), selection: wrap.state.selection };
}
