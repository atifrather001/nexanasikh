// Checks electron/updates.cjs against a made-up GitHub: which installer each computer gets, and that a bad, missing or
// cancelled download never opens.
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { UpdateState } from '../src/types';

const require = createRequire(import.meta.url);
const { createUpdater, isNewer } = require('../electron/updates.cjs');
const { installerName } = require('../electron/installers.cjs');

const REPO = 'https://github.com/atifrather001/nexanasikh';
const ARM = 'Nexanasikh-9.9.9-macOS-arm64.dmg';
const WINDOWS = 'Nexanasikh-9.9.9-Windows-x64.exe';

const body = (name: string) => Buffer.from(`installer ${name}`.repeat(1000));
const release = () => ({
  tag_name: 'v9.9.9',
  assets: [ARM, WINDOWS].map((name) => ({
    name,
    state: 'uploaded',
    size: body(name).length,
    digest: `sha256:${createHash('sha256').update(body(name)).digest('hex')}` as string | null,
    browser_download_url: `${REPO}/releases/download/v9.9.9/${name}`,
  })),
});

interface Setup {
  platform?: string;
  options?: Record<string, unknown>;
  release?: ReturnType<typeof release>;
  prepare?: (dir: string) => void;
  watch?: (s: UpdateState, u: { cancel(): void }) => void;
}

async function run({ platform = 'darwin', options, release: rel = release(), prepare, watch }: Setup = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'nexanasikh-updates-'));
  const opened: string[] = [];
  const revealed: string[] = [];
  let downloads = 0;
  const updater = createUpdater({
    appName: 'Nexanasikh',
    version: '1.0.0',
    repoUrl: REPO,
    platform,
    installerName: (v: string) => installerName(v, platform),
    downloadsDir: () => dir,
    fetch: async (url: string) => {
      if (url === 'https://api.github.com/repos/atifrather001/nexanasikh/releases/latest') return new Response(JSON.stringify(rel));
      downloads++;
      return new Response(body(basename(url)));
    },
    openPath: async (f: string) => {
      opened.push(basename(f));
      return '';
    },
    reveal: (f: string) => void revealed.push(basename(f)),
    onState: (s: UpdateState) => watch?.(s, updater),
    ...options,
  });
  try {
    prepare?.(dir);
    const state = await updater.run();
    return { state, opened, revealed, downloads, files: readdirSync(dir).sort() };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

describe('check for updates', () => {
  it('compares versions by number', () => {
    expect(isNewer('1.10.0', '1.9.9')).toBe(true);
    expect(isNewer('v2.0.0', '1.99.0')).toBe(true);
    expect(isNewer('1.0.0', '1.0.0')).toBe(false);
    expect(isNewer('1.9.0', '1.11.0')).toBe(false);
    expect(isNewer('junk', '1.0.0')).toBe(false);
  });

  it('looks for the file names electron-builder makes', () => {
    const config = readFileSync(join(__dirname, '../electron-builder.yml'), 'utf8');
    const made = [...config.matchAll(/artifactName: (.+)/g)].map((m) =>
      m[1]!.replace('${productName}', 'Nexanasikh').replace('${version}', '9.9.9'),
    );
    expect(made).toContain(ARM.replace('.dmg', '.${ext}'));
    expect(made).toContain(WINDOWS.replace('.exe', '.${ext}'));
  });

  it.each([
    ['darwin', ARM],
    ['win32', WINDOWS],
  ])('downloads and opens the installer for %s', async (platform, name) => {
    const r = await run({ platform });
    expect(r.state.action).toBe('quit');
    expect([r.opened, r.files]).toEqual([[name], [name]]);
  });

  it('shows the file in its folder when it cannot be opened', async () => {
    const r = await run({ options: { openPath: async () => 'no app for this' } });
    expect(r.revealed).toEqual([ARM]);
    expect(r.state.text).toContain('Downloads folder');
  });

  it('downloads nothing when this is the newest version', async () => {
    const r = await run({ options: { version: '9.9.9' } });
    expect([r.state.status, r.files]).toEqual(['current', []]);
  });

  it('never keeps or opens a damaged, unverifiable, foreign or missing installer', async () => {
    const change = (f: (r: ReturnType<typeof release>) => void) => {
      const r = release();
      f(r);
      return r;
    };
    for (const rel of [
      change((r) => (r.assets[0]!.digest = `sha256:${'0'.repeat(64)}`)),
      change((r) => (r.assets[0]!.digest = null)),
      change((r) => (r.assets[0]!.browser_download_url = `https://example.com/${ARM}`)),
      change((r) => (r.assets = [])),
    ]) {
      const r = await run({ release: rel });
      expect([r.state.status, r.opened, r.files]).toEqual(['error', [], []]);
    }
  });

  it('reuses an earlier download and leaves other files alone', async () => {
    const again = await run({ prepare: (d) => writeFileSync(join(d, ARM), body(ARM)) });
    expect([again.downloads, again.opened]).toEqual([0, [ARM]]);
    const other = await run({ prepare: (d) => writeFileSync(join(d, ARM), 'mine') });
    expect([other.opened, other.files.length]).toEqual([['Nexanasikh-9.9.9-macOS-arm64 (2).dmg'], 2]);
  });

  it('cancels without leaving a file', async () => {
    const r = await run({ watch: (s, u) => s.status === 'downloading' && u.cancel() });
    expect([r.state.status, r.opened, r.files]).toEqual(['idle', [], []]);
  });

  it('explains connection problems', async () => {
    const offline = await run({ options: { fetch: async () => Promise.reject(new TypeError('offline')) } });
    expect(offline.state.text).toMatch(/internet connection/);
    const limited = await run({ options: { fetch: async () => new Response('{}', { status: 403 }) } });
    expect(limited.state.text).toMatch(/limiting/);
    const stalled = await run({
      options: { stallMs: 50, fetch: (_u: string, { signal }: { signal: AbortSignal }) => new Promise((_, no) => signal.addEventListener('abort', () => no(signal.reason))) },
    });
    expect(stalled.state.status).toBe('error');
  });
});
