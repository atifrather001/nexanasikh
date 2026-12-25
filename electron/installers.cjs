'use strict';

// The installer file names in a Nexanasikh release, as set by "artifactName" in
// electron-builder.yml. Change both together, or Check for Updates won't find
// the file (tests/updates.test.ts checks this).
function installerName(version, platform) {
  if (platform === 'darwin') return `Nexanasikh-${version}-macOS-arm64.dmg`;
  if (platform === 'win32') return `Nexanasikh-${version}-Windows-x64.exe`;
  return null;
}

module.exports = { installerName };
