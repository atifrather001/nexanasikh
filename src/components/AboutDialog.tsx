import React, { useEffect, useState } from 'react';
import { Bug, ScrollText, Copy, X, ArrowLeft } from 'lucide-react';
import { useUpdates } from './useUpdates';

const REPO_URL = 'https://github.com/atifrather001/nexanasikh';

function GithubMark({ size = 15 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M12 .5a12 12 0 0 0-3.79 23.39c.6.11.82-.26.82-.58v-2.03c-3.34.72-4.04-1.61-4.04-1.61-.55-1.39-1.33-1.76-1.33-1.76-1.09-.75.08-.73.08-.73 1.2.08 1.84 1.24 1.84 1.24 1.07 1.84 2.81 1.31 3.5 1 .1-.78.42-1.31.76-1.61-2.66-.3-5.47-1.33-5.47-5.93 0-1.31.47-2.38 1.24-3.22-.13-.31-.54-1.52.12-3.17 0 0 1-.32 3.3 1.23a11.5 11.5 0 0 1 6 0c2.28-1.55 3.29-1.23 3.29-1.23.66 1.65.25 2.86.12 3.17.77.84 1.24 1.91 1.24 3.22 0 4.61-2.81 5.63-5.48 5.92.43.37.81 1.1.81 2.22v3.29c0 .32.22.7.83.58A12 12 0 0 0 12 .5Z" />
    </svg>
  );
}

const CREDITS = `# Licenses and third-party software

Nexanasikh is free and open source software under the MIT License.
Copyright © 2026 NexaSecure Cloud and AI.

Nexanasikh is an original, independent implementation inspired by Katib (© 2017 Abdullah Arif). It contains none of Katib's code or assets. The bundled fonts are third-party SIL Open Font License fonts.

## Libraries

### urdu-text-utils — MIT
Roman Urdu ↔ Urdu script transliteration and text processing.
https://github.com/Zaid-maker/urdu-text-utils

### CodeMirror 6 — MIT
Editor component. https://codemirror.net/

### markdown-it — MIT
Markdown parser. https://github.com/markdown-it/markdown-it

### docx — MIT
Microsoft Word document generation. https://github.com/dolanmiu/docx

### DOMPurify — MPL-2.0 / Apache-2.0
HTML sanitization. https://github.com/cure53/DOMPurify

### lucide-react — ISC
Icons. https://lucide.dev/

### Electron — MIT
https://github.com/electron/electron

### React — MIT
https://react.dev/

### Vite, TypeScript, Vitest — MIT
Build and test tooling.

### unicode-name — MIT
Unicode character names for the Transform menu.

## Roman Urdu language data

- Urdu spellchecking dictionary, Kashif Aqeel and contributors — LGPL 2.1 or later. https://github.com/gooselinux/hunspell-ur
- FrequencyWords 2018 Urdu, Hermit Dave — CC BY-SA 4.0. https://github.com/hermitdave/FrequencyWords
- Dakshina word pairs, via AI4Bharat Aksharantar — CC BY-SA 4.0. https://github.com/google-research-datasets/dakshina
- IndicCorp word pairs, via AI4Bharat Aksharantar — CC0. https://indicnlp.ai4bharat.org/aksharantar/
- Word sequence counts from Urdu Wikipedia contributors — CC BY-SA 3.0. https://ur.wikipedia.org/

Sources and changes: public/language/NOTICE.md. LGPL 2.1 text: public/language/LGPL-2.1.txt.

## Fonts — SIL Open Font License 1.1

- Kawkab Mono — Copyright (c) 2015 Abdullah Arif; portions Adobe Systems Incorporated. Reserved Font Name 'Source'.
- Amiri — Copyright (c) 2010–2013 Khaled Hosny.
- Amiri Typewriter — Portions Copyright (c) 2015 Khaled Hosny; digitized data copyright (c) 2012–2015 Mozilla Foundation and Telefonica S.A. Reserved Font Name 'Fira'.
- Noto Serif, Noto Naskh Arabic, Noto Kufi Arabic, Noto Nastaliq Urdu — Google / Noto Project.
- Noto Sans Syriac Eastern, Estrangela, Western — Google / Noto Project.
- Scheherazade — Copyright (c) 1994–2015 SIL International.
- Thabit — Arabeyes.

This Font Software is licensed under the SIL Open Font License, Version 1.1.
The fonts may be bundled, embedded, redistributed and/or sold with software
provided that the copyright notice and this license accompany each copy. The
fonts may not be sold by themselves; Reserved Font Names may not be used by
derivatives without permission. Documents created with these fonts are not
affected by the OFL. Full text: public/licenses/OFL-1.1.txt.

## MIT License (Nexanasikh)

Permission is hereby granted, free of charge, to any person obtaining a copy of
this software and associated documentation files (the "Software"), to deal in
the Software without restriction, including without limitation the rights to
use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies
of the Software, and to permit persons to whom the Software is furnished to do
so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
`;

function renderCredits(md: string): string {
  return md
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/^### (.+)$/gm, '<h3>$1</h3>')
    .replace(/^## (.+)$/gm, '<h2>$1</h2>')
    .replace(/^# (.+)$/gm, '<h1>$1</h1>')
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/^\s*-\s+(.+)$/gm, '<li>$1</li>')
    .replace(/\n\n/g, '</p><p>')
    .replace(/\n/g, '<br>');
}

export interface AboutDialogProps {
  onClose: () => void;
  initialView?: 'about' | 'licenses';
}

export default function AboutDialog({ onClose, initialView = 'about' }: AboutDialogProps) {
  const [view, setView] = useState<'about' | 'licenses'>(initialView);
  const [info, setInfo] = useState<any>(null);
  const [copied, setCopied] = useState(false);
  const update = useUpdates();

  useEffect(() => {
    let alive = true;
    window.nexa.app
      .info()
      .then((value) => {
        if (alive) setInfo(value);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const version = info?.version || '1.0.0';
  const platformName =
    info?.platform === 'darwin' ? 'macOS' : info?.platform === 'win32' ? 'Windows' : info?.platform || '';
  const osVersion = info?.systemVersion || info?.osRelease || '';
  const versionLines = info
    ? [
        `${info.name} ${info.version}`,
        `Electron ${info.electron} · Chromium ${info.chrome} · Node ${info.node}`,
        `${platformName} ${osVersion} (${info.arch})`,
      ].join('\n')
    : `Nexanasikh ${version}`;

  const copyVersion = async () => {
    try {
      await window.nexa.clipboard.write({ text: versionLines });
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // clipboard unavailable
    }
  };

  if (view === 'licenses') {
    return (
      <div
        className="dialog-overlay"
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
        <div className="dialog licenses-dialog" role="dialog" aria-modal="true" aria-label="Licenses">
          <div className="dialog-header">
            <ScrollText size={20} style={{ color: 'var(--accent)' }} />
            <div style={{ flex: 1 }}>
              <div className="dialog-title">Licenses</div>
              <div className="dialog-sub">Open-source software, fonts and notices</div>
            </div>
            <button className="icon-btn" aria-label="Back to About" title="Back" onClick={() => setView('about')}>
              <ArrowLeft size={16} />
            </button>
            <button className="icon-btn" aria-label="Close" onClick={onClose}>
              <X size={16} />
            </button>
          </div>
          <div
            className="licenses-body"
            dangerouslySetInnerHTML={{ __html: renderCredits(CREDITS) }}
          />
        </div>
      </div>
    );
  }

  return (
    <div
      className="dialog-overlay about-overlay"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="about-card" role="dialog" aria-modal="true" aria-label="About Nexanasikh">
        <button className="about-close" aria-label="Close" onClick={onClose}>
          <X size={18} />
        </button>
        <img className="about-icon" src="./icon-256.png" alt="Nexanasikh icon" draggable={false} />
        <h1 className="about-name">Nexanasikh</h1>
        <div className="about-version">Version {version}</div>
        {update && (
          <div className="about-update">
            <button onClick={() => window.nexa.updates.act(update.action)}>{update.button}</button>
            <p role="status" className={update.status === 'error' ? 'error' : undefined}>{update.text}</p>
          </div>
        )}
        <div className="about-tagline">An App by NexaSecure Cloud and AI</div>
        <p className="about-desc">
          A private, local-first Markdown writing studio for Windows and macOS. Write in Urdu,
          Arabic and other right-to-left languages, transliterate English into Urdu or Arabic as
          you type, and sync your notes to your cloud folder.
        </p>
        <div className="about-buttons">
          <button onClick={() => void window.nexa.app.openExternal(REPO_URL)}>
            <GithubMark /> GitHub
          </button>
          <button onClick={() => void window.nexa.app.openExternal(`${REPO_URL}/issues`)}>
            <Bug size={15} /> Report issue
          </button>
          <button onClick={() => setView('licenses')}>
            <ScrollText size={15} /> Licenses
          </button>
        </div>
        <div className="about-info">
          <div>
            {info?.name || 'Nexanasikh'} {version}
          </div>
          <div>
            Electron {info?.electron || '45'} · Chromium {info?.chrome || ''} · Node {info?.node || ''}
          </div>
          <div>
            {platformName} {osVersion} ({info?.arch || ''})
          </div>
        </div>
        <button className="about-copy" onClick={copyVersion}>
          <Copy size={13} /> {copied ? 'Copied!' : 'Copy version info'}
        </button>
        <div className="about-footer">
          <div>© 2026 NexaSecure Cloud and AI</div>
          <div>
            Free and open source under the MIT License.{' '}
            <button onClick={() => setView('licenses')}>Source ↗</button>
          </div>
          <div className="about-includes">
            Includes Electron, React, CodeMirror, markdown-it, docx, urdu-text-utils and other
            open-source software.
          </div>
        </div>
      </div>
    </div>
  );
}
