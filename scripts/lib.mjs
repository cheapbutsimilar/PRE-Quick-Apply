import { readFileSync } from 'node:fs';
import { homedir, platform } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const BUNDLE_ID = 'com.prequickapply.panel';
/** Folder name inside the CEP extensions folder — the same one the Windows installer uses. */
export const EXTENSION_DIR_NAME = 'PRE-Quick-Apply';
export const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));

export const isMac = platform() === 'darwin';
export const isWin = platform() === 'win32';

/** Per-user CEP extensions folder. */
export function cepExtensionsDir() {
  if (isMac) return join(homedir(), 'Library', 'Application Support', 'Adobe', 'CEP', 'extensions');
  if (isWin) return join(process.env.APPDATA ?? join(homedir(), 'AppData', 'Roaming'), 'Adobe', 'CEP', 'extensions');
  return null;
}

export const c = {
  ok: (s) => `\x1b[32m✔\x1b[0m ${s}`,
  warn: (s) => `\x1b[33m!\x1b[0m ${s}`,
  err: (s) => `\x1b[31m✖\x1b[0m ${s}`,
  dim: (s) => `\x1b[2m${s}\x1b[0m`,
};
