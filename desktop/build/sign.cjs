// Windows code signing (I3): one hook for every way HelaO2 may sign.
//
// electron-builder calls this for each file it signs (HELARROW.exe, the
// uninstaller, the installer) through win.signtoolOptions.sign. Run by hand:
//   node build/sign.cjs --check            say which signing mode is set up, and whether it is complete
//   node build/sign.cjs <file.exe>…        sign files
//   node build/sign.cjs --verify-dist      check the signatures in dist/ (skipped when signing is off)
//
// Settings come from the environment, or from desktop/signing.env (never
// committed; copy signing.env.example). HELARROW_SIGN picks the mode:
//   off      (default) unsigned build
//   azure    Azure Trusted Signing: cloud keys, fully automatic, works on GitHub Actions
//   store    a certificate in the Windows certificate store, such as a USB token (by thumbprint)
//   pfx      a .pfx/.p12 file (path or base64) and its password
//   command  any vendor's signing command, with {file} for the file (DigiCert KeyLocker, SSL.com eSigner…)
'use strict';
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const MODES = ['off', 'azure', 'store', 'pfx', 'command'];
const DEFAULT_TIMESTAMP = 'http://timestamp.digicert.com';
const AZURE_TIMESTAMP = 'http://timestamp.acs.microsoft.com';

/** KEY=VALUE lines (# comments, optional quotes) → object. */
function parseEnvFile(text) {
  const out = {};
  for (const raw of String(text).split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq < 1) continue;
    let value = line.slice(eq + 1).trim();
    if (/^(['"]).*\1$/.test(value)) value = value.slice(1, -1);
    out[line.slice(0, eq).trim()] = value;
  }
  return out;
}

/** The environment with desktop/signing.env underneath it (real environment variables win). */
function signingEnv(env = process.env, file = path.join(__dirname, '..', 'signing.env')) {
  let fromFile = {};
  try {
    fromFile = parseEnvFile(fs.readFileSync(file, 'utf8'));
  } catch {
    // No signing.env: the environment alone decides.
  }
  const merged = { ...fromFile };
  for (const [k, v] of Object.entries(env)) if (v !== undefined && v !== '') merged[k] = v;
  return merged;
}

function mode(env) {
  const m = String(env.HELARROW_SIGN || 'off').trim().toLowerCase();
  if (!MODES.includes(m)) throw new Error(`HELARROW_SIGN="${env.HELARROW_SIGN}" is not one of ${MODES.join(', ')}`);
  return m;
}

/** What a mode still needs (empty when it is ready). */
function missing(env) {
  const need = {
    off: [],
    azure: ['AZURE_TRUSTED_SIGNING_ENDPOINT', 'AZURE_TRUSTED_SIGNING_ACCOUNT', 'AZURE_TRUSTED_SIGNING_PROFILE'],
    store: ['HELARROW_SIGN_SHA1'],
    pfx: ['HELARROW_SIGN_PFX'],
    command: ['HELARROW_SIGN_COMMAND'],
  }[mode(env)];
  const gaps = need.filter((k) => !env[k]);
  if (mode(env) === 'azure' && !(env.AZURE_CLIENT_SECRET || env.AZURE_CLIENT_CERTIFICATE_PATH)) {
    // Without a service principal the module falls back to an interactive or Azure CLI login, which is fine on a PC.
    if (env.CI) gaps.push('AZURE_TENANT_ID + AZURE_CLIENT_ID + AZURE_CLIENT_SECRET');
  }
  if (mode(env) === 'command' && env.HELARROW_SIGN_COMMAND && !env.HELARROW_SIGN_COMMAND.includes('{file}')) gaps.push('{file} in HELARROW_SIGN_COMMAND');
  return gaps;
}

/** signtool.exe: SIGNTOOL_PATH, else the newest Windows SDK, else the PATH. */
function findSigntool(env, exists = fs.existsSync, list = (d) => fs.readdirSync(d)) {
  if (env.SIGNTOOL_PATH) return env.SIGNTOOL_PATH;
  const kits = path.win32.join(env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)', 'Windows Kits', '10', 'bin');
  try {
    const versions = list(kits).filter((v) => /^\d+\.\d+\.\d+\.\d+$/.test(v))
      .sort((a, b) => b.localeCompare(a, undefined, { numeric: true }));
    for (const v of versions) {
      const p = path.win32.join(kits, v, 'x64', 'signtool.exe');
      if (exists(p)) return p;
    }
  } catch {
    // No Windows SDK folder.
  }
  return 'signtool.exe';
}

/** A .pfx given as base64 (a CI secret) goes to a temporary file; a path is used as it is. */
function pfxFile(value) {
  if (fs.existsSync(value)) return value;
  if (!/^[A-Za-z0-9+/=\s]{200,}$/.test(value)) throw new Error('HELARROW_SIGN_PFX is neither a file nor base64');
  const p = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'helarrow-sign-')), 'cert.pfx');
  fs.writeFileSync(p, Buffer.from(value.replace(/\s+/g, ''), 'base64'));
  return p;
}

const psQuote = (s) => `'${String(s).replace(/'/g, "''")}'`;
const shQuote = (s) => (process.platform === 'win32' ? `"${s}"` : `'${String(s).replace(/'/g, "'\\''")}'`);

/** The command that signs one file in this mode: { cmd, args } or { shell }; null when signing is off. */
function signCommand(file, env, deps = {}) {
  const m = mode(env);
  if (m === 'off') return null;
  const gaps = missing(env);
  if (gaps.length) throw new Error(`Signing mode "${m}" needs ${gaps.join(', ')} (see docs/SIGNING.md)`);
  const ts = env.HELARROW_SIGN_TIMESTAMP || (m === 'azure' ? AZURE_TIMESTAMP : DEFAULT_TIMESTAMP);
  const desc = ['/d', 'HELARROW', '/du', 'https://github.com/LasaKaru/Helaarrow'];
  if (m === 'azure') {
    const script = [
      "$ErrorActionPreference = 'Stop'",
      'if (-not (Get-Module -ListAvailable -Name TrustedSigning)) { Install-PackageProvider -Name NuGet -MinimumVersion 2.8.5.201 -Force -Scope CurrentUser | Out-Null; Install-Module -Name TrustedSigning -Force -Scope CurrentUser -Repository PSGallery }',
      `Invoke-TrustedSigning -Endpoint ${psQuote(env.AZURE_TRUSTED_SIGNING_ENDPOINT)} -CodeSigningAccountName ${psQuote(env.AZURE_TRUSTED_SIGNING_ACCOUNT)} -CertificateProfileName ${psQuote(env.AZURE_TRUSTED_SIGNING_PROFILE)} -Files ${psQuote(file)} -FileDigest SHA256 -TimestampRfc3161 ${psQuote(ts)} -TimestampDigest SHA256 -Description 'HELARROW'`,
    ].join('; ');
    return { cmd: env.HELARROW_SIGN_POWERSHELL || 'powershell.exe', args: ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', script] };
  }
  if (m === 'command') return { shell: env.HELARROW_SIGN_COMMAND.split('{file}').join(shQuote(file)) };
  const signtool = (deps.findSigntool || findSigntool)(env);
  const base = ['sign', '/fd', 'sha256', '/tr', ts, '/td', 'sha256', ...desc];
  if (m === 'store') {
    return { cmd: signtool, args: [...base, '/sha1', env.HELARROW_SIGN_SHA1.replace(/\s+/g, '').toUpperCase(), ...(env.HELARROW_SIGN_MACHINE === '1' ? ['/sm'] : []), file] };
  }
  const pfx = (deps.pfxFile || pfxFile)(env.HELARROW_SIGN_PFX);
  return { cmd: signtool, args: [...base, '/f', pfx, ...(env.HELARROW_SIGN_PASSWORD ? ['/p', env.HELARROW_SIGN_PASSWORD] : []), file] };
}

/** Run a command, retrying twice (timestamp servers and token PIN prompts can fail once). */
function run(c, label) {
  for (let attempt = 1; ; attempt++) {
    const r = c.shell ? spawnSync(c.shell, { shell: true, stdio: 'inherit' }) : spawnSync(c.cmd, c.args, { stdio: 'inherit' });
    if (r.status === 0) return;
    if (attempt >= 3) throw new Error(`${label} failed (exit ${r.status ?? r.error?.message})`);
    console.warn(`  ${label} failed, trying again in ${attempt * 5} s…`);
    spawnSync(process.execPath, ['-e', `setTimeout(() => {}, ${attempt * 5000})`]);
  }
}

function signFile(file, env = signingEnv()) {
  const c = signCommand(file, env);
  if (!c) return false;
  console.log(`  • signing ${path.basename(file)} (${mode(env)})`);
  run(c, `signing ${path.basename(file)}`);
  return true;
}

/** electron-builder hook: { path, hash, isNest, … }. Only SHA-256 is used (win.signtoolOptions.signingHashAlgorithms). */
async function electronBuilderSign(configuration) {
  const env = signingEnv();
  if (mode(env) === 'off') {
    if (!electronBuilderSign.warned) console.log('  • code signing is off (HELARROW_SIGN): the build is unsigned');
    electronBuilderSign.warned = true;
    return;
  }
  signFile(configuration.path, env);
}

function verifyDist(env = signingEnv(), dist = path.join(__dirname, '..', 'dist')) {
  if (mode(env) === 'off') {
    console.log('Signing is off: nothing to verify.');
    return;
  }
  const files = [];
  if (fs.existsSync(dist)) {
    for (const f of fs.readdirSync(dist)) if (f.endsWith('.exe')) files.push(path.join(dist, f));
    const app = path.join(dist, 'win-unpacked', 'HELARROW.exe');
    if (fs.existsSync(app)) files.push(app);
  }
  if (!files.length) throw new Error(`No .exe in ${dist} to verify`);
  if (env.HELARROW_SIGN_VERIFY === '0') return console.log('Verification skipped (HELARROW_SIGN_VERIFY=0, e.g. a self-signed test certificate).');
  const signtool = findSigntool(env);
  for (const f of files) run({ cmd: signtool, args: ['verify', '/pa', '/tw', f] }, `verifying ${path.basename(f)}`);
  console.log(`✓ ${files.length} signed file(s) verified`);
}

module.exports = electronBuilderSign;
module.exports.default = electronBuilderSign;
Object.assign(module.exports, { MODES, parseEnvFile, signingEnv, mode, missing, findSigntool, signCommand, signFile, verifyDist });

if (require.main === module) {
  const args = process.argv.slice(2);
  try {
    const env = signingEnv();
    if (args[0] === '--check' || !args.length) {
      const m = mode(env);
      const gaps = missing(env);
      console.log(m === 'off' ? 'Code signing: off (unsigned build). See docs/SIGNING.md to turn it on.' : gaps.length ? `Code signing: ${m}, but it still needs ${gaps.join(', ')}` : `Code signing: ${m} — ready`);
      process.exit(gaps.length ? 1 : 0);
    } else if (args[0] === '--verify-dist') {
      verifyDist(env);
    } else {
      if (mode(env) === 'off') throw new Error('HELARROW_SIGN is off: set a mode first (docs/SIGNING.md)');
      for (const f of args) signFile(path.resolve(f), env);
    }
  } catch (e) {
    console.error(`✗ ${e.message}`);
    process.exit(1);
  }
}
