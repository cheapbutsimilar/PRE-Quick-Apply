/**
 * CEP-only: download + install an update with Node (the panel runs with
 * --enable-nodejs, Node is reached through window.cep_node).
 *
 *   Windows → download PRE-Quick-Apply_<v>_setup.exe, verify SHA-256, run it with /S (silent, per-user).
 *   macOS   → download PRE-Quick-Apply_<v>_cep.zip, verify, unpack with ditto, swap the extension folder.
 *
 * Nothing here is bundled for the browser at runtime unless Node is present.
 */
import type { ReleaseAsset, ReleaseInfo } from './release';
import { withManifestChecksums } from './release';

/* eslint-disable @typescript-eslint/no-explicit-any */
type NodeRequire = (id: string) => any;

export type InstallStep = 'downloading' | 'installing';
export type ProgressFn = (step: InstallStep, progress?: number | null) => void;

const USER_AGENT = 'PRE-Quick-Apply-Updater';
const MAX_REDIRECTS = 6;

export function getNodeRequire(): NodeRequire | null {
  const w = window as unknown as { cep_node?: { require?: NodeRequire }; require?: NodeRequire };
  const req = w.cep_node?.require ?? (typeof w.require === 'function' ? w.require : undefined);
  if (typeof req !== 'function') return null;
  try {
    req('fs');
    return req;
  } catch {
    return null;
  }
}

export class UpdateError extends Error {
  constructor(
    public code: 'DEV_INSTALL' | 'NO_ASSET' | 'CHECKSUM' | 'DOWNLOAD' | 'INSTALL' | 'UNSUPPORTED_OS',
    message: string,
  ) {
    super(message);
    this.name = 'UpdateError';
  }
}

function get(req: NodeRequire, url: string, redirects = 0): Promise<any> {
  const https = req('https');
  return new Promise((resolve, reject) => {
    const r = https.get(url, { headers: { 'User-Agent': USER_AGENT, Accept: 'application/octet-stream' } }, (res: any) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        res.resume();
        if (redirects >= MAX_REDIRECTS) return reject(new UpdateError('DOWNLOAD', 'Too many redirects'));
        return resolve(get(req, new URL(res.headers.location, url).toString(), redirects + 1));
      }
      if (res.statusCode !== 200) {
        res.resume();
        return reject(new UpdateError('DOWNLOAD', `Download failed (HTTP ${res.statusCode})`));
      }
      resolve(res);
    });
    r.on('error', (e: Error) => reject(new UpdateError('DOWNLOAD', e.message)));
    r.setTimeout?.(60_000, () => r.destroy(new Error('Download timed out')));
  });
}

async function downloadText(req: NodeRequire, url: string): Promise<string> {
  const res = await get(req, url);
  return new Promise((resolve, reject) => {
    let body = '';
    res.setEncoding('utf8');
    res.on('data', (c: string) => (body += c));
    res.on('end', () => resolve(body));
    res.on('error', reject);
  });
}

/** Stream `asset` to `dest`, reporting progress; resolves with the file's SHA-256. */
async function downloadFile(req: NodeRequire, asset: ReleaseAsset, dest: string, onProgress: ProgressFn): Promise<string> {
  const fs = req('fs');
  const crypto = req('crypto');
  const res = await get(req, asset.url);
  const total = Number(res.headers['content-length']) || asset.size || 0;
  const hash = crypto.createHash('sha256');
  const out = fs.createWriteStream(dest);
  let received = 0;
  return new Promise((resolve, reject) => {
    res.on('data', (chunk: Uint8Array) => {
      received += chunk.length;
      hash.update(chunk);
      onProgress('downloading', total ? Math.min(1, received / total) : null);
    });
    res.on('error', (e: Error) => reject(new UpdateError('DOWNLOAD', e.message)));
    out.on('error', (e: Error) => reject(new UpdateError('DOWNLOAD', e.message)));
    out.on('finish', () => resolve(hash.digest('hex')));
    res.pipe(out);
  });
}

/** Pull SHA-256 checksums from latest.json (if the release has one). */
async function withChecksums(req: NodeRequire, release: ReleaseInfo): Promise<ReleaseInfo> {
  if (!release.manifest) return release;
  try {
    return withManifestChecksums(release, JSON.parse(await downloadText(req, release.manifest.url)));
  } catch (e) {
    if (e instanceof SyntaxError) return release;
    throw e;
  }
}

async function downloadVerified(req: NodeRequire, asset: ReleaseAsset, dest: string, onProgress: ProgressFn): Promise<void> {
  if (!asset.sha256 || !/^[a-f0-9]{64}$/i.test(asset.sha256)) {
    throw new UpdateError('CHECKSUM', 'Missing SHA-256. Download this release manually from GitHub.');
  }
  const actual = await downloadFile(req, asset, dest, onProgress);
  if (asset.sha256.toLowerCase() !== actual.toLowerCase()) {
    req('fs').rmSync(dest, { force: true });
    throw new UpdateError('CHECKSUM', `Checksum mismatch for ${asset.name} — download discarded.`);
  }
}

/**
 * A panel loaded from a source checkout (`npm run link`, `npm run link -- --dev`)
 * must not be overwritten by a release build.
 */
export function isDevInstall(req: NodeRequire, extensionPath: string): boolean {
  const fs = req('fs');
  const path = req('path');
  try {
    if (fs.lstatSync(extensionPath).isSymbolicLink()) return true;
    const real = fs.realpathSync(extensionPath);
    if (path.resolve(real) !== path.resolve(extensionPath)) return true;
    const parent = path.dirname(real);
    return fs.existsSync(path.join(parent, 'package.json')) && fs.existsSync(path.join(parent, 'src'));
  } catch {
    return false;
  }
}

function tempDir(req: NodeRequire, version: string): string {
  const fs = req('fs');
  const os = req('os');
  const path = req('path');
  const dir = path.join(os.tmpdir(), 'PRE-Quick-Apply-update', version);
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function run(req: NodeRequire, file: string, args: string[]): Promise<void> {
  const { execFile } = req('child_process');
  return new Promise((resolve, reject) => {
    execFile(file, args, { windowsHide: true, timeout: 5 * 60_000 }, (err: (Error & { code?: number }) | null) => {
      if (err) reject(new UpdateError('INSTALL', `${file.split(/[\\/]/).pop()} failed${err.code !== undefined ? ` (exit ${err.code})` : ''}: ${err.message}`));
      else resolve();
    });
  });
}

async function installWindows(req: NodeRequire, release: ReleaseInfo, onProgress: ProgressFn): Promise<void> {
  const asset = release.installer;
  if (!asset) throw new UpdateError('NO_ASSET', `Release ${release.tag} has no Windows installer.`);
  const path = req('path');
  const exe = path.join(tempDir(req, release.version), asset.name);
  await downloadVerified(req, asset, exe, onProgress);
  onProgress('installing', null);
  // Per-user NSIS installer: no UAC prompt; /S = silent. It replaces the extension folder in place.
  await run(req, exe, ['/S']);
  try {
    req('fs').rmSync(exe, { force: true });
  } catch {
    /* temp cleanup is best-effort */
  }
}

async function installMac(req: NodeRequire, release: ReleaseInfo, extensionPath: string, onProgress: ProgressFn): Promise<void> {
  const asset = release.cep;
  if (!asset) throw new UpdateError('NO_ASSET', `Release ${release.tag} has no CEP zip.`);
  const fs = req('fs');
  const path = req('path');
  const zip = path.join(tempDir(req, release.version), asset.name);
  await downloadVerified(req, asset, zip, onProgress);
  onProgress('installing', null);

  // Unpack next to the extension (same volume → atomic renames).
  const staging = path.join(path.dirname(extensionPath), `.pqa-update-${Date.now()}`);
  const previous = `${extensionPath}.previous`;
  try {
    await run(req, '/usr/bin/ditto', ['-x', '-k', zip, staging]);
    const fresh = path.join(staging, 'PRE-Quick-Apply');
    if (!fs.existsSync(path.join(fresh, 'CSXS', 'manifest.xml'))) throw new UpdateError('INSTALL', 'Update archive is missing CSXS/manifest.xml');
    fs.rmSync(previous, { recursive: true, force: true });
    fs.renameSync(extensionPath, previous);
    try {
      fs.renameSync(fresh, extensionPath);
    } catch (e) {
      fs.renameSync(previous, extensionPath); // roll back
      throw e;
    }
    fs.rmSync(previous, { recursive: true, force: true });
  } finally {
    fs.rmSync(staging, { recursive: true, force: true });
    fs.rmSync(zip, { force: true });
  }
}

/** Download + install `release`. Throws UpdateError (DEV_INSTALL → caller should open the release page instead). */
export async function installWithNode(req: NodeRequire, release: ReleaseInfo, extensionPath: string, onProgress: ProgressFn): Promise<void> {
  if (isDevInstall(req, extensionPath)) {
    throw new UpdateError('DEV_INSTALL', 'This panel runs from a source checkout (npm run link) — update with git pull && npm run build.');
  }
  const platform: string = req('os').platform();
  onProgress('downloading', 0);
  const full = await withChecksums(req, release);
  if (platform === 'win32') return installWindows(req, full, onProgress);
  if (platform === 'darwin') return installMac(req, full, extensionPath, onProgress);
  throw new UpdateError('UNSUPPORTED_OS', `Updates are not supported on ${platform}.`);
}
