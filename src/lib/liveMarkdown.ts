/**
 * Shows Markdown as formatted text while you write. The symbols (#, **, > …)
 * appear only on the line being edited.
 */
import { markdown } from '@codemirror/lang-markdown';
import { syntaxTree } from '@codemirror/language';
import { StateEffect, StateField, type EditorState, type Range } from '@codemirror/state';
import { Decoration, EditorView, ViewPlugin, WidgetType, type DecorationSet, type ViewUpdate } from '@codemirror/view';
import { GFM, type MarkdownConfig } from '@lezer/markdown';

const highlightDelimiter = { resolve: 'Highlight', mark: 'HighlightMark' };

/** ==highlighted text==, as the preview reads it. */
const Highlight: MarkdownConfig = {
  defineNodes: ['Highlight', 'HighlightMark'],
  parseInline: [{
    name: 'Highlight',
    after: 'Emphasis',
    parse(cx, next, pos) {
      if (next !== 61 || cx.char(pos + 1) !== 61 || cx.char(pos + 2) === 61 || cx.slice(pos - 1, pos) === '=') return -1;
      const before = cx.slice(pos - 1, pos);
      const after = cx.slice(pos + 2, pos + 3);
      return cx.addDelimiter(highlightDelimiter, pos, pos + 2, /\S/.test(after), /\S/.test(before));
    },
  }],
};

export const markdownLanguageSupport = () => markdown({ extensions: [GFM, Highlight] });

type SyntaxNode = ReturnType<typeof syntaxTree>['topNode'];

function inside(state: EditorState, pos: number, side: -1 | 1, names: RegExp): boolean {
  for (let node: SyntaxNode | null = syntaxTree(state).resolveInner(pos, side); node; node = node.parent) {
    if (names.test(node.name)) return true;
  }
  return false;
}

export const setLiveFormatting = StateEffect.define<boolean>();

export const liveFormatting = StateField.define<boolean>({
  create: () => true,
  update(value, tr) {
    for (const effect of tr.effects) if (effect.is(setLiveFormatting)) return effect.value;
    return value;
  },
});

class Bullet extends WidgetType {
  eq() {
    return true;
  }
  toDOM() {
    const span = document.createElement('span');
    span.className = 'cm-md-bullet';
    span.textContent = '•';
    return span;
  }
}

class Checkbox extends WidgetType {
  constructor(readonly checked: boolean) {
    super();
  }
  eq(other: Checkbox) {
    return other.checked === this.checked;
  }
  toDOM(view: EditorView) {
    const box = document.createElement('input');
    box.type = 'checkbox';
    box.className = 'cm-md-checkbox';
    box.checked = this.checked;
    box.setAttribute('aria-label', 'Done');
    box.onmousedown = (event) => event.preventDefault();
    box.onclick = (event) => {
      event.preventDefault();
      const pos = view.posAtDOM(box);
      const marker = view.state.sliceDoc(pos, pos + 3);
      if (/^\[[ xX]\]$/.test(marker)) {
        view.dispatch({ changes: { from: pos + 1, to: pos + 2, insert: marker === '[ ]' ? 'x' : ' ' } });
      }
    };
    return box;
  }
  ignoreEvent() {
    return true;
  }
}

const hide = Decoration.replace({});
const bullet = Decoration.replace({ widget: new Bullet() });
const highlight = Decoration.mark({ class: 'cm-md-highlight' });
const underline = Decoration.mark({ class: 'cm-md-underline' });
const code = Decoration.mark({ class: 'cm-md-code' });
const lineClass = (name: string) => Decoration.line({ class: name });
const headings = [1, 2, 3, 4, 5, 6].map((n) => lineClass(`cm-md-h cm-md-h${n}`));
const quoteLine = lineClass('cm-md-quote');
const codeLine = lineClass('cm-md-codeblock');
const ruleLine = lineClass('cm-md-rule');

const INLINE_MARKS = new Set(['EmphasisMark', 'StrikethroughMark', 'HighlightMark', 'CodeMark']);

function decorate(view: EditorView): DecorationSet {
  const { state } = view;
  if (!state.field(liveFormatting)) return Decoration.none;
  const { doc } = state;
  const editing = (from: number, to = from) => {
    if (!view.hasFocus) return false;
    const start = doc.lineAt(from).from;
    const end = doc.lineAt(to).to;
    return state.selection.ranges.some((r) => r.from <= end && r.to >= start);
  };
  const out: Range<Decoration>[] = [];
  const add = (decoration: Decoration, from: number, to: number) => {
    if (to > from) out.push(decoration.range(from, to));
  };
  const eachLine = (from: number, to: number, decoration: Decoration) => {
    for (let pos = from; pos <= to; ) {
      const line = doc.lineAt(pos);
      out.push(decoration.range(line.from));
      pos = line.to + 1;
    }
  };
  /** A symbol and the space after it. */
  const withSpace = (to: number) => (state.sliceDoc(to, to + 1) === ' ' ? to + 1 : to);

  let covered = -1;
  for (const { from, to } of view.visibleRanges) {
    syntaxTree(state).iterate({
      from,
      to,
      enter(node) {
        const { name } = node;
        const heading = /^(?:ATX|Setext)Heading(\d)$/.exec(name);
        if (heading) eachLine(node.from, node.to, headings[Number(heading[1]) - 1]);
        else if (name === 'Blockquote') {
          if (node.node.parent?.name !== 'Blockquote') eachLine(node.from, node.to, quoteLine);
        } else if (name === 'FencedCode') {
          eachLine(node.from, node.to, codeLine);
          return false;
        } else if (name === 'InlineCode') add(code, node.from, node.to);
        else if (name === 'Highlight') add(highlight, node.from, node.to);
        else if (name === 'HorizontalRule' && !editing(node.from)) {
          out.push(ruleLine.range(doc.lineAt(node.from).from));
          add(hide, node.from, node.to);
        } else if (name === 'HeaderMark' && !editing(node.from)) {
          const line = doc.lineAt(node.from);
          if (node.from === line.from || !line.text.slice(0, node.from - line.from).trim()) add(hide, node.from, withSpace(node.to));
          else add(hide, node.from - (line.text[node.from - line.from - 1] === ' ' ? 1 : 0), node.to);
        } else if (name === 'QuoteMark' && !editing(node.from)) add(hide, node.from, withSpace(node.to));
        else if (INLINE_MARKS.has(name) && !editing(node.from)) add(hide, node.from, node.to);
        else if (name === 'ListMark' && !editing(node.from)) {
          const item = node.node.parent;
          if (item?.getChild('Task')) add(hide, node.from, withSpace(node.to));
          else if (item?.parent?.name === 'BulletList') add(bullet, node.from, node.to);
        } else if (name === 'TaskMarker' && !editing(node.from)) {
          const checked = state.sliceDoc(node.from, node.to) !== '[ ]';
          add(Decoration.replace({ widget: new Checkbox(checked) }), node.from, node.to);
        } else if (name === 'Link' && !editing(node.from, node.to)) {
          const marks = node.node.getChildren('LinkMark');
          if (node.node.getChild('URL') && marks.length >= 4 && marks[1].from > marks[0].to
            && doc.lineAt(node.from).number === doc.lineAt(node.to).number) {
            add(hide, marks[0].from, marks[0].to);
            add(hide, marks[1].from, node.to);
          }
        }
        return undefined;
      },
    });
    // Markdown has no underline of its own, so the <u> tag is used.
    for (let pos = from; pos <= to; ) {
      const line = doc.lineAt(pos);
      pos = line.to + 1;
      if (line.from <= covered) continue;
      covered = line.from;
      for (const match of line.text.matchAll(/<u>(.+?)<\/u>/gi)) {
        const start = line.from + match.index;
        if (inside(state, start, 1, /^(?:FencedCode|CodeBlock|InlineCode)$/)) continue;
        const end = start + match[0].length;
        add(underline, start + 3, end - 4);
        if (editing(start)) continue;
        add(hide, start, start + 3);
        add(hide, end - 4, end);
      }
    }
  }
  return Decoration.set(out, true);
}

const plugin = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet;
    constructor(view: EditorView) {
      this.decorations = decorate(view);
    }
    update(update: ViewUpdate) {
      if (
        update.docChanged || update.viewportChanged || update.selectionSet || update.focusChanged
        || syntaxTree(update.startState) !== syntaxTree(update.state)
        || update.startState.field(liveFormatting) !== update.state.field(liveFormatting)
      ) {
        this.decorations = decorate(update.view);
      }
    }
  },
  { decorations: (v) => v.decorations },
);

export const liveMarkdown = [liveFormatting, plugin];

/** True inside code, link addresses and tags, where words must stay as typed. */
export function isLiteral(state: EditorState, pos: number): boolean {
  if (inside(state, pos, -1, /^(?:FencedCode|CodeBlock|InlineCode|URL|HTMLTag|Autolink)$/)) return true;
  const line = state.doc.lineAt(pos);
  // An opening ` that isn't closed yet.
  return (line.text.slice(0, pos - line.from).match(/`/g) || []).length % 2 === 1;
}
