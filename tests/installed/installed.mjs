// Runs the smoke test against an installed copy: node tests/installed/installed.mjs <app> <repo> <version>
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
const [exe, repo, version] = process.argv.slice(2);
const { _electron } = createRequire(path.resolve(repo, 'package.json'))('playwright');
const mod = process.platform === 'darwin' ? 'Meta' : 'Control';
const end = process.platform === 'darwin' ? 'Meta+ArrowDown' : 'Control+End';
const assert = (ok, what) => { if (!ok) throw new Error(`FAILED: ${what}`); console.log('  ✓', what); };

// 1. The project's own smoke test, pointed at the installed app.
let test = fs.readFileSync(path.join(repo, 'tests/e2e.mjs'), 'utf8')
  .replace("args: ['.'],", `executablePath: ${JSON.stringify(path.resolve(exe))}, args: [],`)
  .replace("'Meta+ArrowDown'", JSON.stringify(end))
  // Windows also has a Close button in the title bar.
  .replace("getByRole('button', { name: /Close/ })", "locator('[role=dialog]').getByRole('button', { name: /Close/ })");
fs.writeFileSync(path.join(repo, 'tests/e2e-installed.mjs'), test);
const r = spawnSync(process.execPath, ['tests/e2e-installed.mjs'], { cwd: repo, stdio: 'inherit' });
fs.rmSync(path.join(repo, 'tests/e2e-installed.mjs'));
assert(r.status === 0, 'smoke test passes on the installed app');

// 2. What is new in this version.
const userData = fs.mkdtempSync(path.join(os.tmpdir(), 'nexa-installed-'));
const env = { ...process.env, NEXA_USER_DATA: userData, NEXA_E2E: '1' };
const start = async () => {
  const app = await _electron.launch({ executablePath: path.resolve(exe), args: [], env, timeout: 60000 });
  const page = await app.firstWindow();
  await page.waitForSelector('.cm-content', { timeout: 20000 });
  await page.waitForTimeout(2500);
  return { app, page };
};
let { app, page } = await start();
assert(await app.evaluate(({ app }) => app.getVersion()) === version, `version is ${version}`);
const text = () => page.locator('.cm-content').innerText();
await page.locator('.cm-content').click();
await page.keyboard.press(end);
await page.keyboard.type('\n\nshukriya ', { delay: 40 });
assert((await text()).includes('شکریہ'), 'shukriya becomes شکریہ');
await page.keyboard.press('Backspace');
await page.waitForTimeout(200);
assert((await text()).includes('shukriya'), 'Backspace brings back what was typed');
await page.keyboard.press('Escape');
await page.keyboard.type('\n\nQWERTY9', { delay: 40 });
await page.keyboard.press('Escape');
await page.keyboard.press('Shift+Home');
await page.keyboard.press(`${mod}+b`);
await page.waitForTimeout(300);
const note = () => fs.readdirSync(userData, { recursive: true }).filter((f) => f.endsWith('.md')).map((f) => fs.readFileSync(path.join(userData, f), 'utf8')).join('\n');
await page.waitForTimeout(2500);
assert(note().includes('**QWERTY9**'), 'Bold wraps the selected text, and the note is saved');
await app.close();
({ app, page } = await start());
assert(note().includes('**QWERTY9**'), 'the note is still there after a restart');
await app.close();
console.log('INSTALLED APP PASSED');
