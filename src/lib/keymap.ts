/**
 * Central keyboard-shortcut mapping. The renderer handles these chords so the
 * same shortcuts work with the in-app menu (Windows) and the native macOS menu
 * (whose custom items are registered with registerAccelerator: false to avoid
 * double execution).
 */

export interface KeyEventLike {
  key: string;
  code: string;
  metaKey: boolean;
  ctrlKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
}

export function keyEventToCommand(event: KeyEventLike, platform: string): string | null {
  const mod = platform === 'darwin' ? event.metaKey : event.ctrlKey;
  if (!mod) return null;
  const { code, altKey: alt, shiftKey: shift } = event;

  if (alt && !shift && /^Digit[1-6]$/.test(code)) {
    return `format.heading${code.slice(5)}`;
  }

  switch (code) {
    case 'KeyN':
      return !alt && !shift ? 'file.new' : null;
    case 'KeyO':
      return !alt && !shift ? 'file.open' : null;
    case 'KeyS':
      return !alt && !shift ? 'file.save' : null;
    case 'KeyP':
      return !alt && !shift ? 'file.print' : null;
    case 'KeyF':
      if (!shift && alt) return 'edit.replace';
      if (!shift && !alt) return 'edit.find';
      return null;
    case 'KeyG':
      return !alt ? (shift ? 'edit.findPrevious' : 'edit.findNext') : null;
    case 'KeyB':
      return !alt && !shift ? 'format.bold' : null;
    case 'KeyI':
      if (alt && !shift) return 'format.image';
      if (!alt && !shift) return 'format.italic';
      return null;
    case 'KeyU':
      return !alt && !shift ? 'format.underline' : null;
    case 'KeyX':
      return shift && !alt ? 'format.strikethrough' : null;
    case 'KeyK':
      return !alt && !shift ? 'format.link' : null;
    case 'KeyT':
      if (alt && !shift) return 'translit.selection';
      if (!alt && !shift) return 'view.toggleFormatSidebar';
      return null;
    case 'KeyR':
      return !alt && !shift ? 'view.togglePreview' : null;
    case 'Backslash':
      return !alt && !shift ? 'view.toggleNotesSidebar' : null;
    case 'Comma':
      return !alt && !shift ? 'app.settings' : null;
    case 'Backquote':
      return !alt ? (shift ? 'format.codeBlock' : 'format.inlineCode') : null;
    case 'Digit8':
      return shift && !alt ? 'format.bulletList' : null;
    case 'Digit9':
      return shift && !alt ? 'format.taskList' : null;
    case 'Digit7':
      return shift && !alt ? 'format.numberedList' : null;
    case 'Period':
      return shift && !alt ? 'format.blockquote' : null;
    case 'KeyH':
      if (alt && !shift) return 'format.hr';
      return shift && !alt ? 'format.highlight' : null;
    case 'KeyL':
      return shift && !alt ? 'view.toggleNight' : null;
    case 'KeyC':
      return alt && shift ? 'edit.copyHtml' : null;
    case 'Minus':
      return !alt ? 'view.fontDecrease' : null;
    case 'Equal':
      return !alt ? 'view.fontIncrease' : null;
    case 'NumpadAdd':
      return 'view.fontIncrease';
    case 'NumpadSubtract':
      return 'view.fontDecrease';
    case 'Digit0':
      return !alt && !shift ? 'view.fontReset' : null;
    default:
      return null;
  }
}

export function formatShortcut(shortcut: string, platform: string): string {
  const isMac = platform === 'darwin';
  const parts = shortcut.split('+');
  const out: string[] = [];
  for (const part of parts) {
    switch (part.toLowerCase()) {
      case 'mod':
        out.push(isMac ? '⌘' : 'Ctrl');
        break;
      case 'cmd':
      case 'meta':
        out.push(isMac ? '⌘' : 'Ctrl');
        break;
      case 'ctrl':
        out.push(isMac ? '⌃' : 'Ctrl');
        break;
      case 'alt':
        out.push(isMac ? '⌥' : 'Alt');
        break;
      case 'shift':
        out.push(isMac ? '⇧' : 'Shift');
        break;
      default:
        out.push(part);
    }
  }
  return isMac ? out.join('') : out.join('+');
}

/** True when the shortcut should be ignored because the user is typing in a form field. */
export function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.closest('.cm-editor')) return false;
  return Boolean(target.closest('input, textarea, select, [contenteditable="true"]'));
}
