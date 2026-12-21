#!/usr/bin/env node
/**
 * Install the extension into the per-user CEP extensions folder.
 *
 *   npm run link              symlink dist/ (run `npm run build` or `npm run watch` first)
 *   npm run link -- --copy    copy dist/ instead of linking
 *   npm run link -- --dev     HMR: panel loads http://127.0.0.1:5173 (run `npm run dev` alongside)
 *   npm run unlink            remove it again
 */
import { cpSync, existsSync, lstatSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { BUNDLE_ID, EXTENSION_DIR_NAME, ROOT, c, cepExtensionsDir, isWin, pkg } from './lib.mjs';

const args = new Set(process.argv.slice(2));
const base = cepExtensionsDir();
if (!base) {
  console.log(c.err('CEP extensions only exist on macOS and Windows.'));
  process.exit(1);
}
// Same folder the Windows installer writes to, so dev links and installs replace each other
// instead of loading the extension twice. Older builds linked under the bundle id.
const target = join(base, EXTENSION_DIR_NAME);
const legacy = join(base, BUNDLE_ID);

function removeDir(p) {
  if (!existsSync(p) && !isLink(p)) return false;
  // rmSync on a symlink / junction removes the link itself, never the linked checkout.
  rmSync(p, { recursive: true, force: true });
  return true;
}

function removeTarget() {
  const legacyRemoved = removeDir(legacy);
  return removeDir(target) || legacyRemoved;
}

function isLink(p) {
  try {
    return lstatSync(p).isSymbolicLink();
  } catch {
    return false;
  }
}

if (args.has('--unlink')) {
  console.log(removeTarget() ? c.ok(`Removed ${target}`) : c.warn(`Nothing at ${target}`));
  process.exit(0);
}

mkdirSync(base, { recursive: true });
removeTarget();

if (args.has('--dev')) {
  // A tiny extension folder whose index.html redirects to the Vite dev server.
  const devDir = join(ROOT, '.cep-dev');
  rmSync(devDir, { recursive: true, force: true });
  mkdirSync(join(devDir, 'CSXS'), { recursive: true });
  const manifest = readFileSync(join(ROOT, 'CSXS/manifest.xml'), 'utf8').replace(/__VERSION__/g, pkg.version);
  writeFileSync(join(devDir, 'CSXS/manifest.xml'), manifest);
  cpSync(join(ROOT, 'jsx'), join(devDir, 'jsx'), { recursive: true });
  cpSync(join(ROOT, '.debug'), join(devDir, '.debug'));
  const helper = `QuickApplyHotkey-${pkg.version}.exe`;
  if (isWin && existsSync(join(ROOT, 'dist', helper))) cpSync(join(ROOT, 'dist', helper), join(devDir, helper));
  writeFileSync(
    join(devDir, 'index.html'),
    `<!doctype html><html><head><meta charset="utf-8"><title>PQA dev</title></head>
<body style="background:#07080b;color:#8891a6;font:12px system-ui;padding:16px">
Connecting to Vite dev server at http://127.0.0.1:5173 … (run <b>npm run dev</b>)
<script>
  var t = setInterval(function () {
    fetch('http://127.0.0.1:5173/').then(function () { clearInterval(t); location.href = 'http://127.0.0.1:5173/'; }).catch(function () {});
  }, 800);
</script></body></html>`,
  );
  symlinkSync(devDir, target, isWin ? 'junction' : 'dir');
  console.log(c.ok(`Dev extension linked: ${target} → ${devDir}`));
  console.log(c.dim('  jsx/host.jsx is copied — re-run this command after editing it, then reload the panel.'));
  process.exit(0);
}

const dist = join(ROOT, 'dist');
if (!existsSync(join(dist, 'CSXS', 'manifest.xml'))) {
  console.log(c.err('dist/ is missing — run `npm run build` first.'));
  process.exit(1);
}

if (args.has('--copy')) {
  cpSync(dist, target, { recursive: true });
  console.log(c.ok(`Copied dist/ → ${target}`));
} else {
  symlinkSync(dist, target, isWin ? 'junction' : 'dir');
  console.log(c.ok(`Linked ${target} → ${dist}`));
}
console.log(c.dim('  Premiere Pro ▸ Window ▸ Extensions ▸ PRE Quick Apply (enable debug mode first: npm run debug:enable)'));
