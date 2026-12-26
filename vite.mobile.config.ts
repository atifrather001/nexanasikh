import { createHash } from 'node:crypto';
import { cpSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const languageFiles = readdirSync('public/language').filter((name) => /\.gz$|^urdu_frequency\.txt$/.test(name));

/**
 * The phone app: same editor and Roman Urdu engine, its own small shell.
 *
 *   (default)       dist-mobile   wrapped by Capacitor for the iPhone app
 *   --mode web      dist-web      installable web app
 *   --mode preview  dist-preview  the web app as a private claude.ai page
 */
export default defineConfig(({ mode, command }) => {
  const web = command === 'build' && (mode === 'web' || mode === 'preview');
  const outDir = web ? `dist-${mode}` : 'dist-mobile';
  return {
    base: './',
    plugins: [
      react(),
      {
        name: 'phone-files',
        apply: 'build',
        transformIndexHtml(html) {
          if (mode === 'preview') {
            // The host page sets its own policy and adds its own script.
            return html
              .replace(/<meta\s+http-equiv[^>]*>/, '')
              .replace('</title>', '</title>\n    <meta name="claude:search" content="Nexanasikh, a notes app for writing Urdu and Arabic with English letters. Type a word such as shukriya and pick the Urdu spelling, format it, preview it and back it up. A phone-sized editor and note list in olive green." />');
          }
          if (mode !== 'web') return html;
          return html.replace('</head>', `  <link rel="manifest" href="./manifest.webmanifest" />
    <link rel="apple-touch-icon" href="./apple-touch-icon.png" />
    <link rel="icon" href="./icon-192.png" />
    <meta name="mobile-web-app-capable" content="yes" />
    <meta name="apple-mobile-web-app-title" content="Nexanasikh" />
    <meta name="description" content="Write notes in Urdu and Arabic using English letters. Works offline." />
  </head>`);
        },
        closeBundle() {
          // Capacitor and web servers open index.html.
          renameSync(`${outDir}/mobile.html`, `${outDir}/index.html`);
          if (!web) return;
          // Plain text: web servers zip it themselves, and may refuse or unzip .gz files.
          for (const name of languageFiles.filter((file) => file.endsWith('.gz'))) {
            const file = `${outDir}/language/${name}`;
            writeFileSync(file.replace(/\.gz$/, '.txt'), gunzipSync(readFileSync(file)));
            rmSync(file);
          }
          if (mode === 'preview') return;
          cpSync('src/mobile/web', outDir, { recursive: true });
          const files = (readdirSync(outDir, { recursive: true }) as string[])
            .map((name) => join(outDir, name))
            .filter((file) => statSync(file).isFile() && !file.endsWith('sw.js'))
            .sort();
          const hash = createHash('sha256');
          for (const file of files) hash.update(file).update(readFileSync(file));
          const names = files.map((file) => relative(outDir, file)).filter((name) => name !== 'index.html');
          writeFileSync(`${outDir}/sw.js`, readFileSync(`${outDir}/sw.js`, 'utf8')
            .replace('__VERSION__', hash.digest('hex').slice(0, 12))
            .replace('__FILES__', JSON.stringify(['./', ...names])));
        },
      },
    ],
    define: {
      __LANGUAGE_FILES__: JSON.stringify(web ? languageFiles.map((name) => name.replace(/\.gz$/, '.txt')) : languageFiles),
    },
    server: { host: '127.0.0.1', port: 5174, strictPort: true },
    build: {
      outDir,
      emptyOutDir: true,
      target: 'safari16.4',
      rollupOptions: { input: 'mobile.html' },
    },
  };
});
