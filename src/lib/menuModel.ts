export interface MenuCommandDef {
  label: string;
  id: string;
  shortcut?: string;
}

export interface MenuSeparatorDef {
  separator: true;
}

export interface SubMenuDef {
  label: string;
  submenu: MenuEntryDef[];
}

export type MenuEntryDef = MenuCommandDef | MenuSeparatorDef | SubMenuDef;

export interface MenuGroupDef {
  label: string;
  submenu: MenuEntryDef[];
}

const sep: MenuSeparatorDef = { separator: true };

export const APP_MENUS: MenuGroupDef[] = [
  {
    label: 'File',
    submenu: [
      { label: 'New Note', id: 'file.new', shortcut: 'Mod+N' },
      { label: 'Open…', id: 'file.open', shortcut: 'Mod+O' },
      { label: 'Save', id: 'file.save', shortcut: 'Mod+S' },
      sep,
      {
        label: 'Export As',
        submenu: [
          { label: 'PDF…', id: 'file.export.pdf' },
          { label: 'HTML…', id: 'file.export.html' },
          { label: 'Microsoft Word (.docx)…', id: 'file.export.docx' },
          { label: 'Markdown (.md)…', id: 'file.export.md' },
        ],
      },
      { label: 'Print…', id: 'file.print', shortcut: 'Mod+P' },
    ],
  },
  {
    label: 'Edit',
    submenu: [
      { label: 'Undo', id: 'edit.undo', shortcut: 'Mod+Z' },
      { label: 'Redo', id: 'edit.redo', shortcut: 'Mod+Shift+Z' },
      sep,
      { label: 'Cut', id: 'edit.cut', shortcut: 'Mod+X' },
      { label: 'Copy', id: 'edit.copy', shortcut: 'Mod+C' },
      { label: 'Paste', id: 'edit.paste', shortcut: 'Mod+V' },
      { label: 'Select All', id: 'edit.selectAll', shortcut: 'Mod+A' },
      sep,
      { label: 'Find…', id: 'edit.find', shortcut: 'Mod+F' },
      { label: 'Find Next', id: 'edit.findNext', shortcut: 'Mod+G' },
      { label: 'Find Previous', id: 'edit.findPrevious', shortcut: 'Mod+Shift+G' },
      { label: 'Replace…', id: 'edit.replace', shortcut: 'Mod+Alt+F' },
      sep,
      { label: 'Copy as HTML', id: 'edit.copyHtml', shortcut: 'Mod+Alt+Shift+C' },
    ],
  },
  {
    label: 'View',
    submenu: [
      { label: 'Show Preview', id: 'view.togglePreview', shortcut: 'Mod+R' },
      { label: 'Show Format Sidebar', id: 'view.toggleFormatSidebar', shortcut: 'Mod+T' },
      { label: 'Show Notes Sidebar', id: 'view.toggleNotesSidebar', shortcut: 'Mod+\\' },
      sep,
      {
        label: 'Appearance',
        submenu: [
          { label: 'System', id: 'view.appearance.system' },
          { label: 'Light', id: 'view.appearance.light' },
          { label: 'Dark', id: 'view.appearance.dark' },
        ],
      },
      { label: 'Night Mode', id: 'view.toggleNight', shortcut: 'Mod+Shift+L' },
      { label: 'Responsive Text Sizing', id: 'view.toggleResponsive' },
      sep,
      { label: 'Increase Font Size', id: 'view.fontIncrease', shortcut: 'Mod+=' },
      { label: 'Decrease Font Size', id: 'view.fontDecrease', shortcut: 'Mod+-' },
      { label: 'Reset Font Size', id: 'view.fontReset', shortcut: 'Mod+0' },
      sep,
      { label: 'Show Status Bar', id: 'view.toggleStatusBar' },
      { label: 'Show Line Count', id: 'view.toggleLineCount' },
      sep,
      { label: 'Sync Now', id: 'view.syncNow' },
    ],
  },
  {
    label: 'Format',
    submenu: [
      { label: 'Bold', id: 'format.bold', shortcut: 'Mod+B' },
      { label: 'Italic', id: 'format.italic', shortcut: 'Mod+I' },
      { label: 'Inline Code', id: 'format.inlineCode', shortcut: 'Mod+`' },
      { label: 'Code Block', id: 'format.codeBlock', shortcut: 'Mod+Shift+`' },
      { label: 'Link', id: 'format.link', shortcut: 'Mod+K' },
      { label: 'Image', id: 'format.image', shortcut: 'Mod+Alt+I' },
      sep,
      { label: 'Heading 1', id: 'format.heading1', shortcut: 'Mod+Alt+1' },
      { label: 'Heading 2', id: 'format.heading2', shortcut: 'Mod+Alt+2' },
      { label: 'Heading 3', id: 'format.heading3', shortcut: 'Mod+Alt+3' },
      { label: 'Heading 4', id: 'format.heading4', shortcut: 'Mod+Alt+4' },
      { label: 'Heading 5', id: 'format.heading5', shortcut: 'Mod+Alt+5' },
      { label: 'Heading 6', id: 'format.heading6', shortcut: 'Mod+Alt+6' },
      sep,
      { label: 'Blockquote', id: 'format.blockquote', shortcut: 'Mod+Shift+.' },
      { label: 'Unordered List', id: 'format.bulletList', shortcut: 'Mod+Shift+8' },
      { label: 'Ordered List', id: 'format.numberedList', shortcut: 'Mod+Shift+7' },
      { label: 'Horizontal Rule', id: 'format.hr', shortcut: 'Mod+Alt+H' },
      sep,
      {
        label: 'Writing Direction',
        submenu: [
          { label: 'Automatic', id: 'format.direction.auto' },
          { label: 'Left to Right', id: 'format.direction.ltr' },
          { label: 'Right to Left', id: 'format.direction.rtl' },
        ],
      },
      { label: 'Highlight Diacritics', id: 'format.toggleDiacritics' },
    ],
  },
  {
    label: 'Insert',
    submenu: [
      { label: 'Line Break', id: 'insert.lineBreak' },
      { label: 'Link', id: 'insert.link' },
      { label: 'Image', id: 'insert.image' },
      { label: 'Code Block', id: 'insert.codeBlock' },
      sep,
      {
        label: 'Implicit Directional Marks',
        submenu: [
          { label: 'Left-to-Right Mark (LRM)', id: 'insert.lrm' },
          { label: 'Right-to-Left Mark (RLM)', id: 'insert.rlm' },
          { label: 'Arabic Letter Mark (ALM)', id: 'insert.alm' },
          { label: 'Zero-Width Joiner (ZWJ)', id: 'insert.zwj' },
          { label: 'Zero-Width Non-Joiner (ZWNJ)', id: 'insert.zwnj' },
        ],
      },
      {
        label: 'Explicit Directional Marks',
        submenu: [
          { label: 'Left-to-Right Embedding (LRE)', id: 'insert.lre' },
          { label: 'Right-to-Left Embedding (RLE)', id: 'insert.rle' },
          { label: 'Pop Directional Formatting (PDF)', id: 'insert.pdf' },
          { label: 'Left-to-Right Override (LRO)', id: 'insert.lro' },
          { label: 'Right-to-Left Override (RLO)', id: 'insert.rlo' },
        ],
      },
      {
        label: 'Directional Isolates',
        submenu: [
          { label: 'Left-to-Right Isolate (LRI)', id: 'insert.lri' },
          { label: 'Right-to-Left Isolate (RLI)', id: 'insert.rli' },
          { label: 'First-Strong Isolate (FSI)', id: 'insert.fsi' },
          { label: 'Pop Directional Isolate (PDI)', id: 'insert.pdi' },
        ],
      },
    ],
  },
  {
    label: 'Transform',
    submenu: [
      { label: 'Convert to HTML Entities', id: 'transform.htmlEntities' },
      { label: 'Convert to Unicode Names', id: 'transform.unicodeNames' },
      { label: 'Strip Diacritics', id: 'transform.stripDiacritics' },
      sep,
      { label: 'Transliterate Latin to Urdu', id: 'transform.latinToUrdu' },
      { label: 'Transliterate Latin to Arabic', id: 'transform.latinToArabic' },
      { label: 'Transliterate Latin to Hebrew', id: 'transform.latinToHebrew' },
      { label: 'Transliterate to Latin', id: 'transform.toLatin' },
      sep,
      { label: 'Transliterate Selection (current target)', id: 'translit.selection', shortcut: 'Mod+Alt+T' },
    ],
  },
  {
    label: 'Help',
    submenu: [
      { label: 'Nexanasikh Help', id: 'app.help', shortcut: 'F1' },
      { label: 'Keyboard Shortcuts', id: 'app.shortcuts' },
      sep,
      { label: 'Report an Issue', id: 'app.reportIssue' },
      { label: 'GitHub Repository', id: 'app.github' },
    ],
  },
];

/** Command ids whose checked state should be reflected in menus. */
export const CHECKABLE_COMMANDS: Record<string, string> = {
  'view.togglePreview': 'showPreview',
  'view.toggleFormatSidebar': 'showFormatSidebar',
  'view.toggleNotesSidebar': 'showNotesSidebar',
  'view.toggleResponsive': 'responsiveTextSizing',
  'view.toggleStatusBar': 'showStats',
  'view.toggleLineCount': 'showLineCount',
  'format.toggleDiacritics': 'highlightDiacritics',
};
