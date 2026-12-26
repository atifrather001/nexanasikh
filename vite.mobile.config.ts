import { readdirSync, renameSync } from 'node:fs';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

/** The phone app: same editor and Roman Urdu engine, its own small shell. */
export default defineConfig({
  base: './',
  plugins: [
    react(),
    {
      // Capacitor opens index.html.
      name: 'phone-index',
      apply: 'build',
      closeBundle: () => renameSync('dist-mobile/mobile.html', 'dist-mobile/index.html'),
    },
  ],
  define: {
    __LANGUAGE_FILES__: JSON.stringify(
      readdirSync('public/language').filter((name) => /\.gz$|^urdu_frequency\.txt$/.test(name)),
    ),
  },
  server: { host: '127.0.0.1', port: 5174, strictPort: true },
  build: {
    outDir: 'dist-mobile',
    emptyOutDir: true,
    target: 'safari16.4',
    rollupOptions: { input: 'mobile.html' },
  },
});
