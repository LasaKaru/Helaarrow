// Build the Windows installer, signed when signing is set up (I3).
//   node build/dist.cjs                    build desktop/dist/HELARROW-Setup-<version>.exe
//   node build/dist.cjs --publish always   also upload it to a draft GitHub Release (needs GH_TOKEN)
// Used by build-windows.bat and the Windows job on GitHub Actions. Signing
// settings: the environment or desktop/signing.env (see build/sign.cjs).
'use strict';
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const sign = require('./sign.cjs');

/** electron-builder arguments for this build. */
function builderArgs(env, publish = 'never') {
  const args = ['--win', 'nsis', '--x64', '--publish', publish];
  // The certificate's name, so the auto-updater only installs updates signed by it (I2).
  if (sign.mode(env) !== 'off' && env.HELARROW_PUBLISHER) args.push(`-c.win.signtoolOptions.publisherName=${env.HELARROW_PUBLISHER}`);
  return args;
}

module.exports = { builderArgs };

if (require.main === module) {
  const argv = process.argv.slice(2);
  const i = argv.indexOf('--publish');
  const publish = i >= 0 ? argv[i + 1] : 'never';
  const env = sign.signingEnv();
  const m = sign.mode(env);
  const gaps = sign.missing(env);
  if (gaps.length) {
    console.error(`✗ Code signing is set to "${m}" but needs ${gaps.join(', ')} (docs/SIGNING.md)`);
    process.exit(1);
  }
  console.log(m === 'off' ? 'Building UNSIGNED (HELARROW_SIGN=off).' : `Building and signing with "${m}".`);
  const cli = require.resolve('electron-builder/cli.js', { paths: [path.join(__dirname, '..')] });
  const r = spawnSync(process.execPath, [cli, ...builderArgs(env, publish)], { cwd: path.join(__dirname, '..'), stdio: 'inherit', env: process.env });
  if (r.status !== 0) process.exit(r.status ?? 1);
  try {
    sign.verifyDist(env);
  } catch (e) {
    console.error(`✗ ${e.message}`);
    process.exit(1);
  }
}
