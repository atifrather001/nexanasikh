'use strict';

/**
 * electron-builder afterPack hook: ad-hoc code-sign the macOS app.
 *
 * The build deliberately has `mac.identity: null` because there is no Apple
 * Developer ID available. Without any signature, macOS Gatekeeper reports the
 * downloaded app as "damaged" and refuses to open it. Ad-hoc signing makes the
 * bundle internally consistent so Gatekeeper shows the standard "unverified
 * developer" prompt instead (users can then allow it from System Settings or
 * remove the quarantine attribute).
 *
 * Only runs on macOS. Windows builds are unaffected.
 */
const { execFileSync } = require('node:child_process');
const path = require('node:path');

module.exports = async function afterPack(context) {
  if (context.electronPlatformName !== 'darwin') return;
  const appName = context.packager.appInfo.productFilename;
  const appPath = path.join(context.appOutDir, `${appName}.app`);
  console.log(`[afterPack] ad-hoc signing ${appPath}`);
  execFileSync('codesign', ['--force', '--deep', '--sign', '-', appPath], {
    stdio: 'inherit',
  });
  execFileSync('codesign', ['--verify', '--deep', '--strict', appPath], {
    stdio: 'inherit',
  });
  console.log('[afterPack] ad-hoc signature verified');
};
