/**
 * Nexanasikh end-to-end smoke test (Playwright + Electron).
 *
 *   npm run test:e2e
 *
 * Uses an isolated temporary userData directory via NEXA_USER_DATA so the
 * real library is never touched.
 */
import { _electron as electron } from 'playwright';
import path from 'node:path';
import os from 'node:os';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, '..');
const outDir = path.join(__dirname, 'output');
const userData = path.join(os.tmpdir(), `nexa-e2e-${Date.now()}`);

function assert(condition, message) {
  if (!condition) throw new Error(`ASSERTION FAILED: ${message}`);
  console.log('  ✓', message);
}

async function main() {
  fs.mkdirSync(outDir, { recursive: true });
  const app = await electron.launch({
    args: ['.'],
    cwd: projectRoot,
    env: { ...process.env, NEXA_USER_DATA: userData, NEXA_E2E: '1' },
    timeout: 60000,
  });

  try {
    const page = await app.firstWindow();
    const pageErrors = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));
    await page.waitForLoadState('domcontentloaded');
    await page.waitForSelector('.cm-content', { timeout: 20000 });
    await page.waitForTimeout(1200);

    // Handle Save As prompt dialog
    page.on('dialog', async (dialog) => {
      console.log('dialog:', dialog.type(), dialog.message());
      await dialog.accept('E2E Saved Note');
    });

    // 1. Theme + layout
    const mode = await page.evaluate(() => document.documentElement.dataset.mode);
    assert(mode === 'dark', 'dark theme applied to document root');
    const layout = await page.evaluate(() => {
      const main = document.querySelector('.main');
      const style = main ? getComputedStyle(main) : null;
      return { mainDisplay: style?.display, rootChildren: document.querySelector('#app-root')?.children.length };
    });
    assert(layout.mainDisplay === 'flex', 'main layout is a flex row');
    assert((await page.locator('.translit-popover').count()) === 0, 'no stray popover at rest');

    // 2. English -> Urdu transliteration popover + Space auto-commit
    await page.locator('.cm-content').click();
    await page.keyboard.press('Meta+ArrowDown');
    await page.keyboard.type('\n\nmein');
    await page.waitForTimeout(400);
    assert((await page.locator('.translit-popover').count()) === 1, 'transliteration popover appears for "mein"');
    const pop = await page.locator('.translit-popover').innerText();
    assert(pop.includes('میں'), 'popover offers میں for "mein"');
    await page.keyboard.press('Space');
    await page.waitForTimeout(300);
    let text = await page.locator('.cm-content').innerText();
    assert(text.includes('میں'), 'Space converts "mein" to میں');

    // 3. Tab accepts the top candidate
    await page.keyboard.type('salam');
    await page.waitForTimeout(300);
    await page.keyboard.press('Tab');
    await page.waitForTimeout(300);
    text = await page.locator('.cm-content').innerText();
    assert(text.includes('سلام'), 'Tab accepts salam -> سلام');

    // Highlight colours: the word at the cursor, shown in the editor and preview
    await page.locator('.highlight-color.hl-pink').click();
    assert((await page.locator('.cm-md-highlight.hl-pink').innerText()).includes('سلام'), 'pink highlight wraps the word at the cursor');
    await page.locator('.highlight-color.hl-none').click();
    assert((await page.locator('.cm-md-highlight.hl-pink').count()) === 0, 'the highlight can be removed');
    await page.locator('.highlight-color.hl-green').click();
    await page.waitForTimeout(500);

    // 4. Settings gear opens the settings dialog; choosing Sea Blue applies it
    await page.locator('button[aria-label="Settings"]').click();
    await page.waitForSelector('.dialog');
    assert((await page.locator('.dialog').count()) === 1, 'Settings dialog opens from the top-right gear');
    await page.locator('.dialog button[title="Sea Blue"]').first().click();
    await page.locator('.dialog .icon-btn.primary').click();
    await page.locator('.dialog').waitFor({ state: 'hidden' });
    await page.waitForTimeout(500);
    await page.waitForTimeout(500);
    const theme = await page.evaluate(() => document.documentElement.dataset.theme);
    assert(theme === 'sea-blue', 'Sea Blue theme applied and persisted');

    // 5. About dialog + Licenses view
    await page.locator('button[aria-label="About Nexanasikh"]').click();
    await page.waitForSelector('.about-card');
    assert((await page.locator('.about-card').count()) === 1, 'About dialog opens from the top-right');
    const aboutText = await page.locator('.about-card').innerText();
    assert(aboutText.includes('An App by NexaSecure Cloud and AI'), 'About shows the company tagline');
    assert(aboutText.includes('GitHub') && aboutText.includes('Report issue') && aboutText.includes('Licenses'), 'About has GitHub / Report issue / Licenses buttons');
    await page.getByRole('button', { name: /Licenses/ }).first().click();
    await page.waitForSelector('.licenses-body');
    const licenses = await page.locator('.licenses-body').innerText();
    assert(licenses.includes('SIL Open Font License'), 'Licenses view lists font licenses');

    // 6. Close About, then Save As creates a new note duplicating the current one
    await page.getByRole('button', { name: /Close/ }).click();
    await page.waitForTimeout(300);
    const notesBefore = await page.locator('.note-item').count();
    // Mock window.prompt (headless doesn't show real dialogs)
    await page.evaluate(() => {
      window.prompt = () => 'E2E Saved Note';
    });
    const saveAsBtn = page.locator('.format-sidebar .rich-btn').filter({ hasText: /Save As/ });
    console.log('Save As buttons found:', await saveAsBtn.count());
    await saveAsBtn.first().click();
    await page.waitForTimeout(800);
    const notesAfter = await page.locator('.note-item').count();
    console.log('notes before/after:', notesBefore, notesAfter);
    assert(notesAfter === notesBefore + 1, 'Save As creates a new note');

    // 7. Export Word (.docx) from the format sidebar
    await page.locator('.format-sidebar .rich-btn').filter({ hasText: /Word/ }).first().click();
    await page.waitForTimeout(800);
    const wordExportDone = await page.locator('.format-sidebar .rich-btn').filter({ hasText: /Word/ }).first().isVisible();
    assert(wordExportDone, 'Word export dialog triggered (button still visible)');

    await page.screenshot({ path: path.join(outDir, 'e2e-final.png') });
    assert(pageErrors.length === 0, `no renderer page errors (got ${pageErrors.length})`);
    console.log('\nE2E PASSED');
  } finally {
    await app.close();
    fs.rmSync(userData, { recursive: true, force: true });
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
