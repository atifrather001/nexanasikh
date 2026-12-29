# Nexanasikh

**[Download Nexanasikh](https://atifrather001.github.io/nexanasikh/)**

Nexanasikh is a free, open source Markdown editor for Urdu, Arabic, Hebrew and other
right-to-left (RTL) languages, for **Mac (Apple silicon)** and **Windows 11**. Type in
Roman letters and get Urdu or Arabic script, see a live preview, and export to PDF,
Word or HTML. Your files stay on your computer. Inspired by [Katib](http://katibapp.com/).

## Download

Get the latest installers from [GitHub Releases](https://github.com/atifrather001/nexanasikh/releases/latest):

- **macOS (Apple Silicon / arm64)**: `Nexanasikh-<version>-macOS-arm64.dmg` (or `.zip`)
- **Windows 11 (x64)**: `Nexanasikh-<version>-Windows-x64.exe`

To publish a new version: bump the version in `package.json` and merge to `main`.
GitHub Actions builds the Windows installer; build the Mac ones on a Mac with
`npm run dist:mac`. Attach all of them to a draft `v<version>` release, then
publish it.

### Updating

From version 1.1.0, click **Check for Updates** in **Settings**, in **About**, or in the app menu on
macOS. If there's a newer release, Nexanasikh downloads the installer for your
computer into Downloads, checks it against the checksum GitHub publishes, and
opens it. Quit Nexanasikh and finish the install as usual. It only looks for
updates when you click. Older versions don't have the button, so download
1.1.0 or later once by hand.

### macOS first launch (Gatekeeper)

Releases are **ad-hoc signed** but not notarized with a paid Apple Developer ID,
so macOS may block the first launch after downloading:

- **"Nexanasikh.app is damaged and can't be opened"** — the app is missing a valid
  signature or still carries the Safari quarantine flag. In Terminal run:

  ```bash
  xattr -dr com.apple.quarantine /Applications/Nexanasikh.app
  open /Applications/Nexanasikh.app
  ```

- Or open **System Settings → Privacy & Security**, scroll to Security, and click
  **Open Anyway** for Nexanasikh.

A fully seamless launch requires an Apple Developer ID certificate + notarization
(`mac.notarize` in electron-builder or `xcrun notarytool`). Ad-hoc signing is
applied automatically by `scripts/after-pack.cjs` so the bundle is at least
internally valid.

## Features (all of Katib, plus more)

- **BiDi-aware Markdown editor** — automatic writing-direction detection per
  paragraph; explicit LTR/RTL/Automatic control
- **Formatting as you write** — headings, bold, lists, checklists and quotes look
  formatted in the editor, and the Markdown symbols show only on the line you're
  editing. Turn it off with **Show formatting** in the Format sidebar
- **Format buttons and shortcuts** — headings, bold, italic, underline,
  strikethrough, highlight, lists, checklists, quotes, links, images, tables,
  code and clear formatting
- **Roman Urdu typing** — type `mera khayal hai` and get `میرا خیال ہے`. It uses the
  words around it to choose between spellings, works offline, and shows ranked
  suggestions. **Backspace** right after a word brings back what you typed
- **Arabic, Hebrew and other scripts** — the same typing with simpler word lists
- **Auto-learned transliterations** — your preferred spellings are remembered
- **Directional marks** — LRM, RLM, ALM, ZWJ, ZWNJ, LRE, RLE, PDF, LRO, RLO,
  LRI, RLI, FSI, PDI (from Katib's Insert menu)
- **Diacritics** — highlighting and stripping (Tashkeel)
- **Numerals** — Western, Arabic-Indic, Persian
- **Live HTML preview** — Bulaq, Furja, Layla, Tabriz, Classic and Custom themes
- **Export** — PDF, HTML and Microsoft Word (.docx)
- **Live statistics** — words, characters, letters, sentences, lines
- **Typography** — bundled OFL fonts (Noto Naskh Arabic, Amiri, Kawkab Mono,
  Scheherazade, Thabit, Noto Nastaliq Urdu, Syriac, …), font size, line height,
  ligatures, kerning, responsive text sizing
- **Night mode** and **light/dark/system appearance**
- **Format sidebar** (`⌘T`) and **notes sidebar** (`⌘\`)
- **Color themes** — Olive Green, Sea Green, Sea Blue, Mustard, Sage, Terracotta,
  Dusty Rose, Lavender, Peach, Mocha, Matcha, Midnight, Cherry, Plum, Ocean, Sand,
  Mint, Charcoal
- **Cloud sync** — two-way folder sync with OneDrive, iCloud Drive, Google Drive,
  Dropbox and Box (tombstone-safe, conflict copies preserved)
- **About + Licenses dialog** — third-party software and OFL font notices,
  matching Katib's credits layout
- **Settings gear + About** — both in the top-right of the window

## Stack

- Electron 45 + React 19 + TypeScript + Vite
- CodeMirror 6 editor with Markdown language support
- An offline Roman Urdu reader shared with NexaPage, with `urdu-text-utils` (MIT) as a fallback
- `docx` for Word export, `DOMPurify` for HTML sanitization
- Bundled SIL OFL 1.1 fonts

## Project layout

```
Nexanasikh/
├── electron/           # Main process (IPC, storage, sync, exports, menus)
├── public/fonts/       # Bundled OFL fonts (copied from Katib)
├── public/language/    # Roman Urdu word data (see its NOTICE.md)
├── src/
│   ├── components/     # React UI (editor, preview, sidebars, dialogs, title bar)
│   ├── lib/            # settings, direction, stats, themes, transliteration, markdown
│   ├── store/          # React state provider
│   ├── types.ts        # Shared TypeScript types / preload API
│   └── main.tsx
├── tests/              # Vitest unit tests
├── build/icon.png      # App icon (generated)
├── electron-builder.yml # Packaging config (macOS arm64 + Windows x64)
└── .github/workflows/release.yml  # CI: Windows x64 build
```

## Scripts

| Script | Purpose |
|--------|---------|
| `npm run dev` | Run Vite + Electron together (hot reload) |
| `npm run build` | Type-check + Vite production build |
| `npm test` | Run Vitest unit tests |
| `npm run dist:mac` | Build & package **macOS arm64** (DMG + zip) |
| `npm run dist:win` | Build & package **Windows x64** (NSIS installer) |
| `npm run dist:dir` | Build an unpacked directory (unsigned) |

## Builds

- **macOS**: Apple Silicon (arm64) only — DMG and zip. No Intel build, as
  requested.
- **Windows**: x64 NSIS installer.
- CI (GitHub Actions) builds the Windows installer on push to `main`; Mac builds
  are made on a Mac.

There is no Intel Mac build — Nexanasikh targets macOS Apple Silicon only.

## Transliteration examples

| You type | Becomes |
|----------|---------|
| `Mein` | `میں` |
| `aap kaise hain` | `آپ کیسے ہیں` |
| `salam` | `سلام` |
| `shukriya` | `شکریہ` |
| `kitab` | `کتاب` |
| `assalamu alaikum` | `السلام عليكم` |
| `shalom` | `שלום` |

## Licenses & third-party software

Nexanasikh is MIT-licensed. It bundles open-source libraries (CodeMirror,
markdown-it, urdu-text-utils, docx, DOMPurify, lucide-react, React, Electron)
and fonts under the SIL Open Font License 1.1. The Roman Urdu data has its own
licenses (`public/language/NOTICE.md`). Full notices are in the app under
**About → Licenses** and mirror Katib's third-party software credits.

The OFL permits bundling and redistribution with software, provided the copyright
notice and license accompany each copy. Fonts may not be sold by themselves, and
Reserved Font Names may not be used in derivatives without permission. Documents
created with these fonts are not affected by the OFL.

## Developing

```bash
git clone https://github.com/atifrather001/nexanasikh.git
cd nexanasikh
npm install
npm run dev
```

The app opens with an empty local library at
`~/Library/Application Support/Nexanasikh/library` (macOS) or
`%APPDATA%/Nexanasikh/library` (Windows). Notes are plain Markdown files with a
small YAML front-matter header, so they sync with any folder-based cloud
provider and are easy to back up by hand.

### iPhone app

The iPhone app is in `src/mobile/`. It reuses the editor, preview and Roman Urdu
engine, and Capacitor wraps it in the Xcode project in `ios/`. It needs Xcode 27
and Node 24 or newer.

```bash
npm run dev:mobile   # try it in a browser, at phone size
npm run ios          # build it and copy it into the Xcode project
npx cap open ios     # open Xcode, then choose a simulator or iPhone and Run
```

Notes are saved as the same Markdown files the desktop app uses, and appear in
the Files app under Nexanasikh. Sync, exports and custom fonts are desktop only.

### Web app

The live copy is at https://atifrather001.github.io/nexanasikh/app/. GitHub Pages serves `docs/`, so to update it run `npm run publish:web`, which rebuilds `docs/app/`, then commit and push to `main`.

`npm run build:web` writes the same phone app to `dist-web/` as a website that can be added to the Home Screen and opens offline. Notes stay in the browser on that device; Settings opens Markdown and text files as new notes, saves all notes as one readable web page, and has a backup and restore. `npm run build:preview` writes a version for a private preview page, without offline use.

## Testing

```bash
npm test          # Vitest unit tests
npm run test:e2e  # Playwright + Electron smoke test (real app, isolated profile)
```

The e2e test launches the built Electron app with `NEXA_USER_DATA` pointing to a
temporary directory, types `mein`, checks the transliteration popover offers
`میں`, presses Space to confirm it becomes `میں`, checks `salam → سلام` via Tab,
opens Settings and switches to the Sea Blue theme, and opens the About/Licenses
dialogs.

## Screenshots

| Main window | Transliteration popover |
| --- | --- |
| ![Nexanasikh main window](docs/screenshots/main-dark.png) | ![Transliteration popover](docs/screenshots/transliteration.png) |

| About | Settings |
| --- | --- |
| ![About dialog](docs/screenshots/about.png) | ![Settings dialog](docs/screenshots/settings.png) |

| Sea Blue theme | Light mode |
| --- | --- |
| ![Sea Blue theme](docs/screenshots/sea-blue.png) | ![Light mode](docs/screenshots/main-light.png) |

---

Nexanasikh is a re-implementation inspired by Katib; it does not contain Katib's
code or assets. Fonts are bundled under their original SIL OFL 1.1 licenses.
