#!/usr/bin/env node
/**
 * Build release assets into release/ (used by .github/workflows/release.yml, works locally too).
 *
 *   npm run release:package                 CEP zip + UXP zip + Windows installer (needs makensis)
 *   node scripts/release.mjs package --version 1.2.3 [--require-installer]
 *   node scripts/release.mjs manifest --version 1.2.3 [--tag v1.2.3] [--repo owner/name] [--notes-file notes.md]
 *
 * Run `npm run build` (and `npm run build:uxp`) first. makensis: `choco install nsis`
 * on Windows, `apt-get install nsis` on Linux, `brew install makensis` on macOS.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, c, pkg } from './lib.mjs';
import { APP_ID, DEFAULT_REPO, assetNames, buildLatestManifest, fileInfo, zipDirectory } from './release-lib.mjs';

const argv = process.argv.slice(2);
const command = argv[0];
const opt = (name, fallback) => {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : fallback;
};
const flag = (name) => argv.includes(`--${name}`);

const version = opt('version', pkg.version);
const releaseDir = join(ROOT, 'release');
const names = assetNames(version);

function makensisAvailable() {
  try {
    execFileSync('makensis', ['-VERSION'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

function packageAssets() {
  const dist = join(ROOT, 'dist');
  if (!existsSync(join(dist, 'CSXS', 'manifest.xml'))) {
    console.log(c.err('dist/ is missing — run `npm run build` first.'));
    process.exit(1);
  }
  if (!existsSync(join(dist, `QuickApplyHotkey-${version}.exe`))) {
    console.log(c.err('Windows shortcut helper missing. Install .NET SDK 8 and run npm run build.'));
    process.exit(1);
  }
  const manifest = readFileSync(join(dist, 'CSXS', 'manifest.xml'), 'utf8');
  if (!manifest.includes(`ExtensionBundleVersion="${version}"`)) {
    console.log(c.err(`dist/CSXS/manifest.xml is not version ${version} — set package.json "version" and rebuild.`));
    process.exit(1);
  }
  mkdirSync(releaseDir, { recursive: true });

  writeFileSync(join(releaseDir, names.cep), zipDirectory(dist, APP_ID));
  console.log(c.ok(`release/${names.cep}`));

  const distUxp = join(ROOT, 'dist-uxp');
  if (existsSync(join(distUxp, 'manifest.json'))) {
    writeFileSync(join(releaseDir, names.uxp), zipDirectory(distUxp));
    console.log(c.ok(`release/${names.uxp}`));
  } else {
    console.log(c.warn('dist-uxp/ missing — skipped UXP zip (npm run build:uxp)'));
  }

  if (!makensisAvailable()) {
    const msg = 'makensis not found — skipped the Windows installer.';
    if (flag('require-installer')) {
      console.log(c.err(msg));
      process.exit(1);
    }
    console.log(c.warn(msg));
    return;
  }
  const out = join(releaseDir, names.installer);
  rmSync(out, { force: true });
  execFileSync(
    'makensis',
    ['-V2', '-WX', `-DVERSION=${version}`, `-DSRC_DIR=${dist}`, `-DOUT_FILE=${out}`, join(ROOT, 'installer', 'pre-quick-apply.nsi')],
    { stdio: 'inherit' },
  );
  console.log(c.ok(`release/${names.installer}`));
}

function writeManifest() {
  const notesFile = opt('notes-file');
  const notes = notesFile && existsSync(notesFile) ? readFileSync(notesFile, 'utf8').trim() : '';
  const assets = {};
  for (const key of ['installer', 'cep', 'uxp']) {
    const p = join(releaseDir, names[key]);
    if (existsSync(p)) assets[key] = { name: names[key], ...fileInfo(p) };
  }
  if (!assets.installer || !assets.cep) {
    console.log(c.err(`release/ must contain ${names.installer} and ${names.cep} — run the package step first.`));
    process.exit(1);
  }
  const manifest = buildLatestManifest({ version, tag: opt('tag', `v${version}`), repo: opt('repo', process.env.GITHUB_REPOSITORY || DEFAULT_REPO), notes, assets });
  writeFileSync(join(releaseDir, names.manifest), `${JSON.stringify(manifest, null, 2)}\n`);
  console.log(c.ok(`release/${names.manifest}`));
}

if (command === 'package') packageAssets();
else if (command === 'manifest') writeManifest();
else {
  console.log('Usage: node scripts/release.mjs <package|manifest> [--version x.y.z] [--tag vx.y.z] [--repo owner/name] [--notes-file f]');
  process.exit(1);
}
