'use strict';

/** Turns a note's Markdown into a Word document. */

const MarkdownIt = require('markdown-it');
const mark = require('markdown-it-mark');
const {
  AlignmentType, BorderStyle, Document, ExternalHyperlink, HeadingLevel, LevelFormat,
  Packer, Paragraph, ShadingType, Table, TableCell, TableRow, TextRun, WidthType,
} = require('docx');

const RTL = /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufefc]/;
const STRONG = /\p{L}/u;

/** Direction of a paragraph from its first letter, as in the preview. */
function directionOf(text, fallback) {
  const letter = STRONG.exec(text);
  if (!letter) return fallback;
  return RTL.test(letter[0]) ? 'rtl' : 'ltr';
}

function plainText(tokens) {
  return tokens.map((t) => (t.children ? plainText(t.children) : t.type.startsWith('html') ? '' : t.content)).join('');
}

const STYLE_TAGS = {
  u: { underline: {} }, mark: { highlight: 'yellow' }, 'mark-green': { highlight: 'green' },
  'mark-blue': { highlight: 'cyan' }, 'mark-pink': { highlight: 'magenta' }, b: { bold: true }, strong: { bold: true },
  i: { italics: true }, em: { italics: true }, s: { strike: true }, del: { strike: true },
};
const TOKEN_STYLES = { strong: 'strong', em: 'em', s: 's', mark: 'mark' };

/** Bold, italic, links and so on within one paragraph. */
function inlineRuns(tokens, rtl) {
  const active = [];
  const root = [];
  let target = root;
  let link = null;
  const run = (options) => {
    const text = options.text || '';
    // Mixed lines: each run keeps the order of its own script.
    target.push(new TextRun({
      ...Object.assign({}, ...active.map((name) => STYLE_TAGS[name])),
      ...(link ? { style: 'Hyperlink' } : {}),
      ...options,
      rightToLeft: text && STRONG.test(text) ? RTL.test(text) : rtl,
    }));
  };
  const close = (name) => {
    const at = active.findLastIndex((item) => item === name || item.startsWith(`${name}-`));
    if (at >= 0) active.splice(at, 1);
  };
  for (const token of tokens) {
    const style = /^(strong|em|s|mark)_(open|close)$/.exec(token.type);
    const tag = token.type === 'html_inline' ? /^<(\/?)([a-z]+)(?:\s+class="hl-([a-z]+)")?\s*(\/?)>$/i.exec(token.content.trim()) : null;
    if (style) {
      if (style[2] === 'open') active.push(TOKEN_STYLES[style[1]]);
      else close(TOKEN_STYLES[style[1]]);
    } else if (tag) {
      const name = tag[2].toLowerCase();
      if (name === 'br') run({ break: 1 });
      else if (STYLE_TAGS[name]) {
        if (tag[1]) close(name);
        else active.push(STYLE_TAGS[`${name}-${tag[3]}`] ? `${name}-${tag[3]}` : name);
      }
    } else if (token.type === 'link_open') {
      link = token.attrGet('href');
      target = [];
    } else if (token.type === 'link_close') {
      if (/^(https?:|mailto:)/i.test(link || '')) root.push(new ExternalHyperlink({ link, children: target }));
      else root.push(...target);
      target = root;
      link = null;
    } else if (token.type === 'code_inline') {
      run({ text: token.content, font: 'Courier New', shading: { type: ShadingType.CLEAR, fill: 'EEEEEE' } });
    } else if (token.type === 'image') run({ text: token.content });
    else if (token.type === 'softbreak') run({ text: ' ' });
    else if (token.type === 'hardbreak') run({ break: 1 });
    else if (token.type === 'text' || token.type === 'text_special') {
      for (const part of token.content.match(/[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufefc][^A-Za-z\u00c0-\u024f]*|[^\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufefc]+/g) || []) {
        run({ text: part });
      }
    }
  }
  return root;
}

function buildBlocks(tokens, documentDirection) {
  const blocks = [];
  const lists = []; // { ordered, instance }
  let instances = 0;
  let quotes = 0;
  let heading = null;
  let marker = null; // the list item still waiting for its first paragraph
  let table = null;

  const paragraph = (inline) => {
    const children = inline.children || [];
    const task = marker && /^\[([ xX])\]\s+/.exec(inline.content);
    if (task && children[0]) children[0].content = children[0].content.replace(/^\[[ xX]\]\s+/, '');
    const rtl = directionOf(plainText(children), documentDirection) === 'rtl';
    const runs = inlineRuns(children, rtl);
    const options = { bidirectional: rtl };
    if (heading) options.heading = HeadingLevel[`HEADING_${heading}`];
    const level = Math.min(lists.length - 1, 8);
    if (task) runs.unshift(new TextRun({ text: `${task[1] === ' ' ? '☐' : '☑'} `, rightToLeft: rtl }));
    else if (marker) options.numbering = { reference: marker.ordered ? 'numbers' : 'bullets', level, instance: marker.instance };
    if (!options.numbering && (level >= 0 || quotes)) options.indent = { start: 720 * (level + 1) + 480 * quotes };
    if (quotes) options.border = { [rtl ? 'right' : 'left']: { style: BorderStyle.SINGLE, size: 12, space: 8, color: '999999' } };
    marker = null;
    return new Paragraph({ ...options, children: runs });
  };

  for (const token of tokens) {
    switch (token.type) {
      case 'heading_open': heading = Number(token.tag.slice(1)); break;
      case 'heading_close': heading = null; break;
      case 'blockquote_open': quotes += 1; break;
      case 'blockquote_close': quotes -= 1; break;
      case 'bullet_list_open':
      case 'ordered_list_open':
        instances += 1;
        lists.push({ ordered: token.type === 'ordered_list_open', instance: instances });
        break;
      case 'bullet_list_close':
      case 'ordered_list_close': lists.pop(); break;
      case 'list_item_open': marker = lists[lists.length - 1]; break;
      case 'list_item_close': marker = null; break;
      case 'table_open': table = { rows: [], cells: [], text: '' }; break;
      case 'tr_open': table.cells = []; break;
      case 'tr_close': table.rows.push(new TableRow({ children: table.cells })); break;
      case 'table_close':
        blocks.push(new Table({
          rows: table.rows,
          visuallyRightToLeft: directionOf(table.text, documentDirection) === 'rtl',
          width: { size: 100, type: WidthType.PERCENTAGE },
        }), new Paragraph({ children: [] }));
        table = null;
        break;
      case 'inline':
        if (table) {
          table.text += token.content;
          const header = table.rows.length === 0;
          table.cells.push(new TableCell({
            children: [paragraph(token)],
            ...(header ? { shading: { type: ShadingType.CLEAR, fill: 'EEEEEE' } } : {}),
          }));
        } else blocks.push(paragraph(token));
        break;
      case 'hr':
        blocks.push(new Paragraph({ children: [], border: { bottom: { style: BorderStyle.SINGLE, size: 6, space: 1, color: 'auto' } } }));
        break;
      case 'fence':
      case 'code_block':
        blocks.push(new Paragraph({
          alignment: AlignmentType.LEFT,
          shading: { type: ShadingType.CLEAR, fill: 'EEEEEE' },
          children: token.content.replace(/\n$/, '').split('\n').map((text, i) => new TextRun({ text, font: 'Courier New', ...(i ? { break: 1 } : {}) })),
        }));
        break;
      default: break;
    }
  }
  return blocks.length ? blocks : [new Paragraph({ children: [] })];
}

function levels(ordered) {
  return Array.from({ length: 9 }, (_, level) => ({
    level,
    format: ordered ? LevelFormat.DECIMAL : LevelFormat.BULLET,
    text: ordered ? `%${level + 1}.` : '•',
    alignment: AlignmentType.START,
    style: { paragraph: { indent: { start: 720 * (level + 1), hanging: 360 } } },
  }));
}

async function markdownToDocx(content, { title, direction }) {
  // Tags are read as tokens; only simple styling ones are used, never raw HTML.
  const md = new MarkdownIt({ html: true, linkify: true, typographer: true }).use(mark);
  const doc = new Document({
    creator: 'Nexanasikh',
    title,
    description: 'Exported from Nexanasikh',
    numbering: { config: [{ reference: 'bullets', levels: levels(false) }, { reference: 'numbers', levels: levels(true) }] },
    sections: [{ children: buildBlocks(md.parse(content || '', {}), direction) }],
  });
  return Packer.toBuffer(doc);
}

module.exports = { markdownToDocx };
