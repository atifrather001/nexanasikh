import { EditorState, type TransactionSpec } from '@codemirror/state';
import { describe, expect, it } from 'vitest';
import { clearFormatting, insertCodeBlock, insertLink, insertRule, insertTable, toggleHeading, toggleInline, toggleList } from '../src/lib/mdFormat';
import { renderMarkdown } from '../src/lib/markdown';

/** `|` marks the cursor, or both ends of the selection. */
function run(marked: string, command: (state: EditorState) => TransactionSpec, times = 1): string {
  const anchor = marked.indexOf('|');
  const second = marked.indexOf('|', anchor + 1);
  let state = EditorState.create({ doc: marked.replace(/\|/g, ''), selection: { anchor, head: second < 0 ? anchor : second - 1 } });
  for (let i = 0; i < times; i++) state = state.update(command(state)).state;
  return state.doc.toString();
}

describe('format commands', () => {
  it('wraps the selected text and never replaces it', () => {
    expect(run('ایک |دو| تین', (s) => toggleInline(s, '**'))).toBe('ایک **دو** تین');
    expect(run('ایک |دو| تین', (s) => toggleInline(s, '<u>', '</u>'))).toBe('ایک <u>دو</u> تین');
  });

  it('takes the formatting off again', () => {
    for (const mark of ['**', '*', '~~', '==', '`']) expect(run('ایک |دو| تین', (s) => toggleInline(s, mark), 2)).toBe('ایک دو تین');
  });

  it('puts a heading on the whole line and can change its level', () => {
    expect(run('ایک د|و', (s) => toggleHeading(s, 2))).toBe('## ایک دو');
    expect(run('# ایک د|و', (s) => toggleHeading(s, 2))).toBe('## ایک دو');
    expect(run('## ایک د|و', (s) => toggleHeading(s, 2))).toBe('ایک دو');
  });

  it('makes and changes lists', () => {
    expect(run('|ایک\nدو|', (s) => toggleList(s, 'number'))).toBe('1. ایک\n2. دو');
    expect(run('|1. ایک\n2. دو|', (s) => toggleList(s, 'task'))).toBe('- [ ] ایک\n- [ ] دو');
    expect(run('|- ایک\n- دو|', (s) => toggleList(s, 'bullet'))).toBe('ایک\nدو');
  });

  it('inserts blocks that the preview draws correctly', () => {
    expect(renderMarkdown(run('سلام|', (s) => insertTable(s, 'کالم')))).toContain('<table>');
    const rule = renderMarkdown(run('سلام|', insertRule));
    expect(rule).toContain('<hr>');
    expect(rule).not.toContain('<h2');
    expect(run('|سلام|', insertCodeBlock)).toBe('```\nسلام\n```\n');
    expect(run('|سلام|', (s) => insertLink(s, false))).toBe('[سلام](url)');
  });

  it('clears formatting but keeps the words', () => {
    expect(run('|# **ایک** ==دو== <u>تین</u> [چار](http://x.y)|', clearFormatting)).toBe('ایک دو تین چار');
  });
});

describe('preview', () => {
  it('shows checklist boxes and highlights', () => {
    const html = renderMarkdown('- [ ] ایک\n- [x] ==دو==');
    expect(html).toContain('☐');
    expect(html).toContain('☑');
    expect(html).toContain('<mark>دو</mark>');
  });
});
