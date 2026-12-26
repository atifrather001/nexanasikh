import MarkdownIt from 'markdown-it';
import footnote from 'markdown-it-footnote';
import deflist from 'markdown-it-deflist';
import taskLists from 'markdown-it-task-lists';
import mark from 'markdown-it-mark';
import DOMPurify from 'dompurify';

const md = new MarkdownIt({
  html: true,
  linkify: true,
  typographer: true,
  breaks: false,
});

md.use(footnote);
md.use(deflist);
md.use(mark);
md.use(taskLists, { enabled: false, label: false });

const defaultLinkOpen =
  md.renderer.rules.link_open ||
  ((tokens, idx, options, _env, self) => self.renderToken(tokens, idx, options));

md.renderer.rules.link_open = (tokens, idx, options, env, self) => {
  tokens[idx].attrSet('target', '_blank');
  tokens[idx].attrSet('rel', 'noopener noreferrer');
  return defaultLinkOpen(tokens, idx, options, env, self);
};

const DIR_TAG_RE = /<(p|li|h[1-6]|blockquote|td|th|dd|dt)(\s[^>]*)?>/gi;

/**
 * Give each block-level Markdown element dir="auto" so mixed Arabic/Urdu and
 * Latin paragraphs align according to their first strong character.
 */
export function addAutoDirection(html: string): string {
  return html.replace(DIR_TAG_RE, (match, tag: string, attrs = '') => {
    if (/\sdir\s*=/i.test(attrs)) return match;
    return `<${tag} dir="auto"${attrs}>`;
  });
}

const SANITIZE_CONFIG = {
  FORBID_TAGS: [
    'script',
    'style',
    'iframe',
    'object',
    'embed',
    'form',
    'input',
    'button',
    'textarea',
    'select',
    'link',
    'meta',
    'base',
  ],
  FORBID_ATTR: ['style'],
  ADD_ATTR: ['target', 'rel', 'dir'],
};

/** Form controls are removed below, so draw checklist boxes as characters. */
function drawCheckboxes(html: string): string {
  return html.replace(/<input class="task-list-item-checkbox"([^>]*)>/g, (_match, attrs: string) =>
    `<span class="task-list-item-checkbox">${attrs.includes('checked') ? '☑' : '☐'}</span>`);
}

/** `keepLines` shows each written line on its own line, as in the editor. */
export function renderMarkdown(source: string, keepLines = false): string {
  md.set({ breaks: keepLines });
  const rendered = drawCheckboxes(md.render(source || ''));
  const safe =
    typeof window !== 'undefined' && DOMPurify && typeof DOMPurify.sanitize === 'function'
      ? DOMPurify.sanitize(rendered, SANITIZE_CONFIG)
      : rendered;
  return addAutoDirection(safe);
}

export function renderMarkdownInline(source: string): string {
  const rendered = md.renderInline(source || '');
  const safe =
    typeof window !== 'undefined' && DOMPurify && typeof DOMPurify.sanitize === 'function'
      ? DOMPurify.sanitize(rendered, SANITIZE_CONFIG)
      : rendered;
  return safe;
}

export default md;
