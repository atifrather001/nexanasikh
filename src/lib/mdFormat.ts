/** Formatting commands: each returns the edit that applies or removes Markdown. */
import type { ChangeSpec, EditorState, Line, TransactionSpec } from '@codemirror/state';

const HEADING = /^#{1,6}\s+/;
const TASK = /^(\s*)[-*+]\s+\[[ xX]\]\s+/;
const BULLET = /^(\s*)[-*+]\s+(?!\[[ xX]\]\s)/;
const NUMBER = /^(\s*)\d+[.)]\s+/;
const QUOTE = /^(\s*)>\s?/;
/** Everything at the start of a line that isn't its text. */
const LINE_PREFIX = /^\s*(?:>\s?)*(?:#{1,6}\s+|[-*+]\s+(?:\[[ xX]\]\s+)?|\d+[.)]\s+)?/;

export type ListKind = 'bullet' | 'number' | 'task' | 'quote';
const LISTS: Record<ListKind, RegExp> = { bullet: BULLET, number: NUMBER, task: TASK, quote: QUOTE };

function selectedLines(state: EditorState): Line[] {
  const { from, to } = state.selection.main;
  const lines: Line[] = [];
  for (let n = state.doc.lineAt(from).number; n <= state.doc.lineAt(to).number; n += 1) lines.push(state.doc.line(n));
  return lines;
}

/** `*` and `**` share a character, so count the run to tell them apart. */
function hasMarkers(before: string, after: string, open: string, close: string): boolean {
  if (open !== '*' && open !== '**') return before.endsWith(open) && after.startsWith(close);
  const stars = Math.min(/\**$/.exec(before)![0].length, /^\**/.exec(after)![0].length);
  return open === '**' ? stars >= 2 : stars % 2 === 1;
}

/** Bold, italic and the like. Applies to the word at the cursor if nothing is selected. */
export function toggleInline(state: EditorState, open: string, close = open): TransactionSpec {
  const { doc } = state;
  const sel = state.selection.main;
  let { from, to } = sel;
  if (sel.empty) {
    const word = state.wordAt(from);
    if (word) ({ from, to } = word);
  } else {
    // Markers beside a space don't count as formatting, so leave spaces out.
    const text = state.sliceDoc(from, to);
    if (text.trim()) {
      from += text.length - text.trimStart().length;
      to -= text.length - text.trimEnd().length;
    }
  }

  const near = 200;
  if (hasMarkers(state.sliceDoc(Math.max(0, from - near), from), state.sliceDoc(to, to + near), open, close)) {
    return { changes: [{ from: from - open.length, to: from }, { from: to, to: to + close.length }] };
  }
  const text = state.sliceDoc(from, to);
  const inside = Math.min(open.length, text.length);
  if (text.length >= open.length + close.length) {
    const lead = open[0] === '*' ? /^\**/.exec(text)![0] : text.slice(0, inside);
    const tail = open[0] === '*' ? /\**$/.exec(text)![0] : text.slice(-close.length);
    if (hasMarkers(lead, tail, open, close) && !text.slice(open.length, -close.length).includes(open)) {
      return { changes: [{ from, to: from + open.length }, { from: to - close.length, to }] };
    }
  }
  if (from === to) {
    return { changes: { from, insert: open + close }, selection: { anchor: from + open.length } };
  }

  // Formatting can't run across paragraphs, so wrap each line's own text.
  const changes: ChangeSpec[] = [];
  let first = -1;
  let last = -1;
  for (let n = doc.lineAt(from).number; n <= doc.lineAt(to).number; n += 1) {
    const line = doc.line(n);
    let start = Math.max(from, line.from + LINE_PREFIX.exec(line.text)![0].length);
    let end = Math.min(to, line.to);
    const part = state.sliceDoc(start, Math.max(start, end));
    if (!part.trim()) continue;
    start += part.length - part.trimStart().length;
    end -= part.length - part.trimEnd().length;
    changes.push({ from: start, insert: open }, { from: end, insert: close });
    if (first < 0) first = start;
    last = end;
  }
  if (first < 0) return {};
  const set = state.changes(changes);
  if (sel.empty) return { changes: set, selection: { anchor: sel.head === to ? set.mapPos(to, -1) : set.mapPos(sel.head, 1) } };
  return { changes: set, selection: { anchor: set.mapPos(first, 1), head: set.mapPos(last, -1) } };
}

function editLines(state: EditorState, changes: ChangeSpec[]): TransactionSpec {
  const set = state.changes(changes);
  const { anchor, head } = state.selection.main;
  return { changes: set, selection: { anchor: set.mapPos(anchor, 1), head: set.mapPos(head, 1) } };
}

function textLines(state: EditorState): Line[] {
  const lines = selectedLines(state);
  return lines.length > 1 ? lines.filter((line) => line.text.trim()) : lines;
}

/** Choosing the heading a line already has turns it back into plain text. */
export function toggleHeading(state: EditorState, level: number): TransactionSpec {
  const lines = textLines(state);
  const prefix = `${'#'.repeat(level)} `;
  const remove = lines.every((line) => new RegExp(`^#{${level}}\\s`).test(line.text));
  return editLines(state, lines.map((line) => {
    const old = (HEADING.exec(line.text) || TASK.exec(line.text) || BULLET.exec(line.text) || NUMBER.exec(line.text) || [''])[0];
    return { from: line.from, to: line.from + old.length, insert: remove ? '' : prefix };
  }));
}

export function toggleList(state: EditorState, kind: ListKind): TransactionSpec {
  const lines = textLines(state);
  const remove = lines.every((line) => LISTS[kind].test(line.text));
  const changes: ChangeSpec[] = lines.map((line, i) => {
    const match = kind === 'quote'
      ? remove ? QUOTE.exec(line.text) : null
      : TASK.exec(line.text) || BULLET.exec(line.text) || NUMBER.exec(line.text) || HEADING.exec(line.text);
    const indent = match?.[1] ?? '';
    const prefix = { bullet: '- ', number: `${i + 1}. `, task: '- [ ] ', quote: '> ' }[kind];
    return { from: line.from, to: line.from + (match?.[0].length ?? 0), insert: remove ? indent : indent + prefix };
  });
  // Text straight after a list or quote would otherwise join its last item.
  const end = lines[lines.length - 1];
  if (!remove && end && end.number < state.doc.lines) {
    const next = state.doc.line(end.number + 1).text;
    if (next.trim() && !/^\s*(?:>|#|[-*+]\s|\d+[.)]\s)/.test(next)) changes.push({ from: end.to, insert: '\n' });
  }
  return editLines(state, changes);
}

/** Put a block on lines of its own, with the blank lines Markdown needs around it. */
function insertBlock(state: EditorState, block: string, selectFrom: number, selectTo = selectFrom): TransactionSpec {
  const { from, to } = state.selection.main;
  const start = state.doc.lineAt(from);
  const end = state.doc.lineAt(to);
  const beforeText = state.sliceDoc(start.from, from).trim();
  const afterText = state.sliceDoc(to, end.to).trim();
  const above = beforeText || (start.number > 1 && state.doc.line(start.number - 1).text.trim());
  const below = afterText || (end.number < state.doc.lines && state.doc.line(end.number + 1).text.trim());
  const lead = beforeText ? '\n\n' : above ? '\n' : '';
  const tail = below ? (afterText ? '\n\n' : '\n') : end.number === state.doc.lines ? '\n' : '';
  return {
    changes: { from, to, insert: lead + block + tail },
    selection: { anchor: from + lead.length + selectFrom, head: from + lead.length + selectTo },
  };
}

export function insertRule(state: EditorState): TransactionSpec {
  return insertBlock(state, '---\n', 4);
}

export function insertCodeBlock(state: EditorState): TransactionSpec {
  const { from, to } = state.selection.main;
  const body = state.sliceDoc(from, to);
  return insertBlock(state, `\`\`\`\n${body}\n\`\`\``, 4, 4 + body.length);
}

export function insertTable(state: EditorState, column: string): TransactionSpec {
  const name = `${column} 1`;
  return insertBlock(state, `| ${name} | ${column} 2 |\n| --- | --- |\n|  |  |\n|  |  |`, 2, 2 + name.length);
}

export function insertLink(state: EditorState, image: boolean): TransactionSpec {
  const { from, to } = state.selection.main;
  const label = state.sliceDoc(from, to) || (image ? 'alt text' : 'text');
  const start = from + (image ? 2 : 1) + label.length + 2;
  return {
    changes: { from, to, insert: `${image ? '!' : ''}[${label}](url)` },
    selection: { anchor: start, head: start + 3 },
  };
}

export function stripMarkdown(text: string): string {
  return text
    .split('\n')
    .map((line) => line.replace(LINE_PREFIX, ''))
    .join('\n')
    .replace(/!?\[([^\]\n]*)\]\([^)\n]*\)/g, '$1')
    .replace(/<\/?(?:u|mark|b|i|strong|em|s|del)(?:\s[^>]*)?>/gi, '')
    .replace(/(\*\*|__|~~|==|`)(?=\S)([^\n]*?\S)\1/g, '$2')
    .replace(/(^|[^\p{L}\p{N}*_])([*_])(?=\S)([^\n]*?\S)\2(?![\p{L}\p{N}])/gmu, '$1$3');
}

/** Remove formatting from the selection, or from the current line. */
export function clearFormatting(state: EditorState): TransactionSpec {
  const sel = state.selection.main;
  const line = state.doc.lineAt(sel.from);
  const from = sel.empty ? line.from : sel.from;
  const to = sel.empty ? line.to : sel.to;
  const plain = stripMarkdown(state.sliceDoc(from, to));
  return {
    changes: { from, to, insert: plain },
    selection: sel.empty ? { anchor: from + plain.length } : { anchor: from, head: from + plain.length },
  };
}
