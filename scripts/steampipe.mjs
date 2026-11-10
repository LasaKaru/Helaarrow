// SteamPipe (S1): writes the app and depot build scripts that steamcmd uploads
// to Steam, from desktop/steam/steampipe.json (ids may come from the
// environment instead), and checks the build folders first.
//
//   node scripts/steampipe.mjs --windows desktop/dist/win-unpacked [--linux desktop/dist/linux-unpacked]
//        [--branch beta] [--desc "text"] [--preview] [--out build/steampipe] [--app main|demo|playtest]
//   --app demo      the Steam demo (npm run desktop:prepare:demo), its own App ID and depots ("demo" in steampipe.json)
//   --app playtest  a Steam Playtest app ("playtest" in steampipe.json)
//
// Then upload (needs a Steam account with publish rights on the app):
//   steamcmd +login <builder account> +run_app_build <out>/app_build_<appid>.vdf +quit
// The CI workflow .github/workflows/steam.yml does all of this. docs/STEAM-PUBLISHING.md explains it.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/**
 * Quote a value for a VDF (Valve KeyValues) file. SteamPipe reads build
 * scripts without escapes (Valve's own samples write "D:\\build_output\\"
 * with single backslashes), so a value can't hold a double quote: it becomes '.
 */
export function vdfQuote(v) {
  return `"${String(v).replace(/"/g, "'").replace(/[\r\n]+/g, ' ')}"`;
}

/** Steam's ids are positive integers. */
export function validId(v) {
  return Number.isInteger(v) && v > 0 && v < 2 ** 32;
}

/**
 * The settings for this build: the file, then the environment
 * (STEAM_APP_ID, STEAM_DEPOT_WINDOWS, STEAM_DEPOT_LINUX).
 */
export function steamConfig(file, env = {}, app = 'main') {
  const num = (v, d) => (v !== undefined && v !== '' ? Number(v) : d);
  if (app !== 'main') {
    // The demo (Next Fest) and Steam Playtest are their own Steam apps with their own depots (W6, Phase 9).
    // Voice packs stay inside their depots: no language depots for them.
    const sub = file[app] ?? {};
    const E = `STEAM_${app.toUpperCase()}_`;
    return {
      appId: num(env[`${E}APP_ID`], sub.appId ?? 0),
      depots: { windows: num(env[`${E}DEPOT_WINDOWS`], sub.depots?.windows ?? 0), linux: num(env[`${E}DEPOT_LINUX`], sub.depots?.linux ?? 0) },
      executables: { windows: file.executables?.windows ?? 'HELARROW.exe', linux: file.executables?.linux ?? 'helarrow' },
      defaultBranch: sub.defaultBranch ?? file.defaultBranch ?? 'beta',
      voiceDepots: {},
    };
  }
  return {
    appId: num(env.STEAM_APP_ID, file.appId),
    depots: { windows: num(env.STEAM_DEPOT_WINDOWS, file.depots?.windows ?? 0), linux: num(env.STEAM_DEPOT_LINUX, file.depots?.linux ?? 0) },
    executables: { windows: file.executables?.windows ?? 'HELARROW.exe', linux: file.executables?.linux ?? 'helarrow' },
    defaultBranch: file.defaultBranch ?? 'beta',
    // Voice packs as Steam language depots (W5): language id → depot id (0 = still in the main depot).
    voiceDepots: Object.fromEntries(Object.entries(file.voiceDepots ?? {}).filter(([lang, id]) => /^[a-z]{2}(-[a-z0-9]{2,4})?$/.test(lang) && lang !== 'en' && validId(Number(id))).map(([lang, id]) => [lang, Number(id)])),
  };
}

/** The Steam apps a build can go to: the game, its demo, and a Steam Playtest. */
export const STEAM_APPS = ['main', 'demo', 'playtest'];

/** Where the desktop build keeps each language's recorded voices (unpacked beside app.asar, so Steam can ship them apart). */
export const VOICE_DIR = 'resources/app.asar.unpacked/web/voice';

/** Steam's branch names: letters, digits, dashes and underscores; "default" is never set live from a script. */
export function validBranch(b) {
  return b === '' || (/^[A-Za-z0-9_-]{1,32}$/.test(b) && b.toLowerCase() !== 'default');
}

/**
 * One depot: everything in its folder, minus development leftovers and
 * (W5) the voice packs that ship in their own language depots.
 */
export function depotBuildVdf({ depotId, contentRoot, exclude = [] }) {
  return [
    '"DepotBuild"',
    '{',
    `\t"DepotID" ${vdfQuote(depotId)}`,
    `\t"ContentRoot" ${vdfQuote(contentRoot)}`,
    '\t"FileMapping"',
    '\t{',
    '\t\t"LocalPath" "*"',
    '\t\t"DepotPath" "."',
    '\t\t"Recursive" "1"',
    '\t}',
    // Steam passes the app id itself; the Spacewar test id must not ship.
    '\t"FileExclusion" "steam_appid.txt"',
    '\t"FileExclusion" "*.pdb"',
    '\t"FileExclusion" "*.blockmap"',
    '\t"FileExclusion" "*.map"',
    ...exclude.map((x) => `\t"FileExclusion" ${vdfQuote(x)}`),
    '}',
    '',
  ].join('\n');
}

/**
 * A language depot (W5): one language's voice pack. Steam installs it only
 * for players who play in that language; without it the game plays the
 * English takes under translated subtitles.
 */
export function voiceDepotVdf({ depotId, contentRoot, lang }) {
  const dir = `${VOICE_DIR}/${lang}`;
  return [
    '"DepotBuild"',
    '{',
    `\t"DepotID" ${vdfQuote(depotId)}`,
    `\t"ContentRoot" ${vdfQuote(contentRoot)}`,
    '\t"FileMapping"',
    '\t{',
    `\t\t"LocalPath" ${vdfQuote(`${dir}/*`)}`,
    `\t\t"DepotPath" ${vdfQuote(dir)}`,
    '\t\t"Recursive" "1"',
    '\t}',
    '}',
    '',
  ].join('\n');
}

/** The app build: which depots, a description, preview or real, and the branch to set live. */
export function appBuildVdf({ appId, desc, depots, branch, preview, buildOutput }) {
  const lines = [
    '"AppBuild"',
    '{',
    `\t"AppID" ${vdfQuote(appId)}`,
    `\t"Desc" ${vdfQuote(desc)}`,
    `\t"BuildOutput" ${vdfQuote(buildOutput)}`,
    `\t"Preview" ${vdfQuote(preview ? 1 : 0)}`,
  ];
  if (branch) lines.push(`\t"SetLive" ${vdfQuote(branch)}`);
  lines.push('\t"Depots"', '\t{');
  for (const d of depots) lines.push(`\t\t${vdfQuote(d.depotId)} ${vdfQuote(d.script)}`);
  lines.push('\t}', '}', '');
  return lines.join('\n');
}

/** Problems with a build folder that would make a broken Steam build. */
export function checkContent(dir, exe) {
  const problems = [];
  if (!dir || !fs.existsSync(dir)) return [`${dir}: folder not found (build it first: see docs/STEAM-PUBLISHING.md)`];
  if (!fs.existsSync(path.join(dir, exe))) problems.push(`${dir}: ${exe} is missing`);
  if (!fs.existsSync(path.join(dir, 'resources', 'app.asar'))) problems.push(`${dir}: resources/app.asar is missing`);
  const steamDll = ['resources/app.asar.unpacked/node_modules/steamworks.js/dist/win64/steam_api64.dll', 'resources/app.asar.unpacked/node_modules/steamworks.js/dist/linux64/libsteam_api.so'];
  if (!steamDll.some((f) => fs.existsSync(path.join(dir, f)))) problems.push(`${dir}: steamworks.js and the Steam API library are not in the build (desktop: npm install steamworks.js)`);
  return problems;
}

/**
 * Write the scripts, plus steam_build.json in each build folder: the app
 * id, so the game knows it is the Steam build (and relaunches through Steam
 * when started directly).
 */
export function prepare({ config, windows, linux, branch, desc, preview, out }) {
  const errors = [];
  if (!validId(config.appId)) errors.push('No Steam App ID yet: set "appId" in desktop/steam/steampipe.json, or STEAM_APP_ID.');
  if (!windows && !linux) errors.push('Nothing to upload: pass --windows and/or --linux build folders.');
  if (windows && !validId(config.depots.windows)) errors.push('No Windows depot id: set depots.windows, or STEAM_DEPOT_WINDOWS.');
  if (linux && !validId(config.depots.linux)) errors.push('No Linux depot id: set depots.linux, or STEAM_DEPOT_LINUX.');
  if (!validBranch(branch)) errors.push(`Branch "${branch}" can't be set live from a script (letters, digits, - and _; never "default": set that live on the Steamworks site).`);
  if (windows) errors.push(...checkContent(windows, config.executables.windows));
  if (linux) errors.push(...checkContent(linux, config.executables.linux));
  if (errors.length) return { ok: false, errors };

  fs.mkdirSync(out, { recursive: true });
  const depots = [];
  // Voice packs with a language depot leave the main depots (W5); only those present in the build count.
  const voiceSource = windows ?? linux;
  const voiceLangs = Object.entries(config.voiceDepots ?? {}).filter(([lang]) => fs.existsSync(path.join(voiceSource, VOICE_DIR, lang)));
  const exclude = voiceLangs.map(([lang]) => `${VOICE_DIR}/${lang}/*`);
  for (const [os, dir] of [['windows', windows], ['linux', linux]]) {
    if (!dir) continue;
    const depotId = config.depots[os];
    const script = `depot_build_${depotId}.vdf`;
    fs.writeFileSync(path.join(out, script), depotBuildVdf({ depotId, contentRoot: path.resolve(dir), exclude }));
    fs.writeFileSync(path.join(dir, 'steam_build.json'), JSON.stringify({ appId: config.appId, restartViaSteam: true }) + '\n');
    depots.push({ depotId, script, os });
  }
  // One language depot per voice pack, from either build (the files are the same on every system).
  for (const [lang, depotId] of voiceLangs) {
    const script = `depot_build_${depotId}.vdf`;
    fs.writeFileSync(path.join(out, script), voiceDepotVdf({ depotId, contentRoot: path.resolve(voiceSource), lang }));
    depots.push({ depotId, script, os: `voice:${lang}` });
  }
  const appScript = path.join(out, `app_build_${config.appId}.vdf`);
  fs.writeFileSync(appScript, appBuildVdf({ appId: config.appId, desc, depots, branch, preview, buildOutput: path.resolve(out, 'output') }));
  return { ok: true, appScript, depots };
}

function args(argv) {
  const o = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--preview') o.preview = true;
    else if (a.startsWith('--')) o[a.slice(2)] = argv[++i];
  }
  return o;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const a = args(process.argv.slice(2));
  const file = JSON.parse(fs.readFileSync(path.join(root, 'desktop/steam/steampipe.json'), 'utf8'));
  const app = a.app ?? 'main';
  if (!STEAM_APPS.includes(app)) {
    console.error(`✗ --app must be one of ${STEAM_APPS.join(', ')}`);
    process.exit(1);
  }
  const config = steamConfig(file, process.env, app);
  const version = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')).version;
  const sha = (process.env.GITHUB_SHA ?? '').slice(0, 7);
  const r = prepare({
    config,
    windows: a.windows,
    linux: a.linux,
    branch: a.branch ?? config.defaultBranch,
    desc: a.desc ?? `HELARROW${app === 'main' ? '' : ` ${app}`} ${version}${sha ? ` (${sha})` : ''}`,
    preview: !!a.preview,
    out: path.resolve(a.out ?? path.join(root, 'build/steampipe')),
  });
  if (!r.ok) {
    for (const e of r.errors) console.error(`✗ ${e}`);
    process.exit(1);
  }
  console.log(`✓ ${r.appScript}`);
  for (const d of r.depots) console.log(`  depot ${d.depotId} (${d.os})`);
  console.log(`\nUpload with:\n  steamcmd +login <builder account> +run_app_build "${r.appScript}" +quit`);
}
