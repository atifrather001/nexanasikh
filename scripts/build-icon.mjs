/**
 * Nexanasikh app-icon builder.
 *
 *   node scripts/build-icon.mjs
 *
 * Renders the brand SVG (olive plate + cream page + Amiri Arabic noon
 * letter + gold bookmark/flourish) with resvg and writes:
 *   build/icon.png       1024 source for electron-builder
 *   build/icon.icns      macOS iconset (via iconutil, macOS only)
 *   build/icon.ico       Windows multi-resolution icon
 *   public/icon.png      About dialog icon (1024)
 *   public/icon-256.png  About dialog icon preview (256)
 *   src/mobile/web/*.png  web app icons (via sips, macOS only)
 *   ios/…/Assets.xcassets  iPhone icon and launch image (via sips, macOS only)
 */
import { Resvg } from '@resvg/resvg-js';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');

export const ICON_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">
<defs>
 <linearGradient id="bg" x1="0" y1="0" x2="0.85" y2="1">
  <stop offset="0" stop-color="#536F47"/><stop offset="0.55" stop-color="#344C34"/><stop offset="1" stop-color="#1F3027"/>
 </linearGradient>
 <linearGradient id="paper" x1="0" y1="0" x2="0" y2="1">
  <stop offset="0" stop-color="#FFF9EA"/><stop offset="1" stop-color="#ECDDBD"/>
 </linearGradient>
 <linearGradient id="gold" x1="0" y1="0" x2="1" y2="1">
  <stop offset="0" stop-color="#F5D67C"/><stop offset="1" stop-color="#C79A3B"/>
 </linearGradient>
 <filter id="soft" x="-30%" y="-30%" width="160%" height="160%">
  <feDropShadow dx="0" dy="24" stdDeviation="26" flood-color="#0B1510" flood-opacity="0.55"/>
 </filter>
</defs>
<rect x="32" y="32" width="960" height="960" rx="216" fill="url(#bg)"/>
<circle cx="800" cy="210" r="190" fill="#FFFFFF" opacity="0.05"/>
<circle cx="210" cy="810" r="220" fill="#FFFFFF" opacity="0.04"/>
<g transform="rotate(-4 512 512)" filter="url(#soft)">
 <rect x="262" y="176" width="500" height="640" rx="52" fill="#E6D7B4"/>
 <rect x="250" y="160" width="500" height="640" rx="52" fill="url(#paper)"/>
 <rect x="318" y="672" width="364" height="14" rx="7" fill="#D8C8A3"/>
 <rect x="360" y="710" width="280" height="14" rx="7" fill="#D8C8A3"/>
 <text x="500" y="590" text-anchor="middle" font-family="Amiri" font-weight="700" font-size="400" fill="#2C4832">ن</text>
 <path d="M 310 620 Q 500 660 690 620" fill="none" stroke="url(#gold)" stroke-width="16" stroke-linecap="round"/>
</g>
<path d="M 726 96 L 812 96 L 812 300 L 769 264 L 726 300 Z" fill="url(#gold)"/>
<g transform="translate(196 210)" fill="url(#gold)"><path d="M0 -38 C 4 -12 12 -4 38 0 C 12 4 4 12 0 38 C -4 12 -12 4 -38 0 C -12 -4 -4 -12 0 -38 Z"/></g>
</svg>`;

const fontFiles = [path.join(root, 'public/fonts/amiri-bold.ttf')];

export function renderIcon(size, svg = ICON_SVG) {
  const resvg = new Resvg(svg, {
    fitTo: { mode: 'width', value: size },
    font: { fontFiles, loadSystemFonts: false, defaultFontFamily: 'Amiri' },
  });
  return resvg.render().asPng();
}

function writeIco(pngs) {
  // pngs: [{ size, data }]
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2); // type = icon
  header.writeUInt16LE(pngs.length, 4);
  const entries = [];
  let offset = 6 + 16 * pngs.length;
  for (const { size, data } of pngs) {
    const entry = Buffer.alloc(16);
    entry.writeUInt8(size >= 256 ? 0 : size, 0);
    entry.writeUInt8(size >= 256 ? 0 : size, 1);
    entry.writeUInt8(0, 2);
    entry.writeUInt8(0, 3);
    entry.writeUInt16LE(1, 4);
    entry.writeUInt16LE(32, 6);
    entry.writeUInt32LE(data.length, 8);
    entry.writeUInt32LE(offset, 12);
    offset += data.length;
    entries.push(entry);
  }
  return Buffer.concat([header, ...entries, ...pngs.map((p) => p.data)]);
}

/** iOS rounds the corners itself and wants images without transparency. */
function writeIosImages() {
  const assets = path.join(root, 'ios/App/App/Assets.xcassets');
  const plate = '<rect x="32" y="32" width="960" height="960" rx="216" fill="url(#bg)"/>';
  const icon = ICON_SVG.replace(plate, '<rect width="1024" height="1024" fill="url(#bg)"/>');
  const splash = ICON_SVG
    .replace('viewBox="0 0 1024 1024"', 'viewBox="-2560 -2560 6144 6144"')
    .replace(plate, `<rect x="-2560" y="-2560" width="6144" height="6144" fill="#23281b"/>${plate}`);
  const opaque = (file, size, svg) => {
    const out = path.resolve(assets, file);
    fs.writeFileSync(out, renderIcon(size, svg));
    const flat = `${out}.jpg`;
    execFileSync('sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '100', out, '--out', flat], { stdio: 'ignore' });
    execFileSync('sips', ['-s', 'format', 'png', flat, '--out', out], { stdio: 'ignore' });
    fs.rmSync(flat);
  };
  opaque('AppIcon.appiconset/AppIcon-512@2x.png', 1024, icon);
  for (const name of ['splash-2732x2732.png', 'splash-2732x2732-1.png', 'splash-2732x2732-2.png']) {
    opaque(`Splash.imageset/${name}`, 2732, splash);
  }
  const web = path.join(root, 'src/mobile/web');
  opaque(path.join(web, 'apple-touch-icon.png'), 180, icon);
  opaque(path.join(web, 'icon-192.png'), 192, icon);
  opaque(path.join(web, 'icon-512.png'), 512, icon);
  console.log('wrote iPhone and web app icons and launch image');
}

function main() {
  // The app icon is now the approved 3D logo, committed as image files
  // (build/icon.*, public/icon*.png). This script still draws the earlier
  // flat design, so it only runs when asked for by name.
  if (!process.argv.includes('--earlier-design')) {
    console.error('Not run: this would replace the current logo with the earlier design. Pass --earlier-design to do that on purpose.');
    process.exit(1);
  }
  const buildDir = path.join(root, 'build');
  fs.mkdirSync(buildDir, { recursive: true });
  fs.mkdirSync(path.join(root, 'public'), { recursive: true });

  const icon1024 = renderIcon(1024);
  fs.writeFileSync(path.join(buildDir, 'icon.png'), icon1024);
  fs.writeFileSync(path.join(root, 'public', 'icon.png'), icon1024);
  fs.writeFileSync(path.join(root, 'public', 'icon-256.png'), renderIcon(256));
  console.log('wrote build/icon.png, public/icon.png, public/icon-256.png');

  // Windows ICO (PNG-compressed entries: 16/32/48/64/128/256)
  const icoSizes = [16, 32, 48, 64, 128, 256];
  const ico = writeIco(icoSizes.map((size) => ({ size, data: renderIcon(size) })));
  fs.writeFileSync(path.join(buildDir, 'icon.ico'), ico);
  console.log('wrote build/icon.ico');

  // macOS iconset + icns (only possible on macOS where iconutil exists)
  if (process.platform === 'darwin') {
    const iconset = path.join(buildDir, 'icon.iconset');
    fs.rmSync(iconset, { recursive: true, force: true });
    fs.mkdirSync(iconset, { recursive: true });
    const map = [
      ['icon_16x16.png', 16],
      ['icon_16x16@2x.png', 32],
      ['icon_32x32.png', 32],
      ['icon_32x32@2x.png', 64],
      ['icon_128x128.png', 128],
      ['icon_128x128@2x.png', 256],
      ['icon_256x256.png', 256],
      ['icon_256x256@2x.png', 512],
      ['icon_512x512.png', 512],
      ['icon_512x512@2x.png', 1024],
    ];
    for (const [name, size] of map) {
      fs.writeFileSync(path.join(iconset, name), renderIcon(size));
    }
    execFileSync('iconutil', ['-c', 'icns', iconset, '-o', path.join(buildDir, 'icon.icns')]);
    fs.rmSync(iconset, { recursive: true, force: true });
    console.log('wrote build/icon.icns');
    writeIosImages();
  } else {
    console.log('skipping icon.icns (not macOS); committed build/icon.icns is used');
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
