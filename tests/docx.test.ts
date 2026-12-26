import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { expect, it } from 'vitest';

const { markdownToDocx } = createRequire(import.meta.url)('../electron/docx.cjs');

it('carries Markdown formatting into Word', async () => {
  const data = await markdownToDocx(
    '# **عنوان**\n\nیہ **موٹا** *ترچھا* ~~کٹا~~ ==نمایاں== <mark class="hl-pink">گلابی</mark> <u>خط</u> ہے\n\n- ایک\n- [x] ہوا\n\n1. پہلا\n\n| ا | ب |\n| --- | --- |\n| ج | د |\n',
    { title: 'Test', direction: 'rtl' },
  );
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'nasikh-docx-')), 'test.docx');
  fs.writeFileSync(file, data);
  // tar reads zip files on macOS and Windows.
  const xml = execFileSync(process.platform === 'linux' ? 'unzip' : 'tar', process.platform === 'linux'
    ? ['-p', file, 'word/document.xml'] : ['-xOf', file, 'word/document.xml'], { encoding: 'utf8' });
  fs.rmSync(path.dirname(file), { recursive: true });
  for (const tag of ['<w:b/>', '<w:i/>', '<w:strike/>', '<w:u ', '<w:tbl>', '<w:numPr>', '<w:bidi/>', 'Heading1', '<w:highlight w:val="yellow"/>', '<w:highlight w:val="magenta"/>']) expect(xml).toContain(tag);
  expect(xml).toContain('ہوا');
  expect(xml).not.toMatch(/\*\*|~~|==|&lt;u&gt;/);
});
