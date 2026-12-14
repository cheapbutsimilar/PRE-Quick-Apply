/**
 * Release helpers shared by scripts/release.mjs, the GitHub release workflow,
 * the in-panel updater (asset naming) and the tests. Pure Node, no dependencies.
 */
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { deflateRawSync } from 'node:zlib';

export const APP_ID = 'PRE-Quick-Apply';
export const DEFAULT_REPO = 'cheapbutsimilar/PRE-Quick-Apply';

/** File names of every release asset for a version (the updater matches on these). */
export function assetNames(version) {
  return {
    installer: `${APP_ID}_${version}_setup.exe`,
    cep: `${APP_ID}_${version}_cep.zip`,
    uxp: `${APP_ID}_${version}_uxp.zip`,
    manifest: 'latest.json',
  };
}

/** "v1.2.3" / "refs/tags/v1.2.3" → "1.2.3"; throws on anything that isn't semver. */
export function versionFromTag(tag) {
  const v = String(tag).replace(/^refs\/tags\//, '').replace(/^v/i, '');
  if (!/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/.test(v)) throw new Error(`Not a semver tag: ${tag}`);
  return v;
}

export function sha256(buf) {
  return createHash('sha256').update(buf).digest('hex');
}

export function downloadUrl(repo, tag, name) {
  return `https://github.com/${repo}/releases/download/${tag}/${encodeURIComponent(name)}`;
}

/**
 * The `latest.json` release manifest.
 * @param {{ version: string, repo?: string, tag?: string, notes?: string, publishedAt?: string,
 *           assets: Record<string, { name: string, size: number, sha256: string }> }} o
 */
export function buildLatestManifest(o) {
  const repo = o.repo ?? DEFAULT_REPO;
  const tag = o.tag ?? `v${o.version}`;
  const assets = {};
  for (const [key, a] of Object.entries(o.assets)) {
    assets[key] = { name: a.name, url: downloadUrl(repo, tag, a.name), size: a.size, sha256: a.sha256 };
  }
  return {
    name: 'PRE Quick Apply',
    version: o.version,
    tag,
    publishedAt: o.publishedAt ?? new Date().toISOString(),
    notes: o.notes ?? '',
    releaseUrl: `https://github.com/${repo}/releases/tag/${tag}`,
    assets,
  };
}

/* ------------------------------ zip (store + deflate, no deps) ------------------------------ */

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

export function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function listFiles(dir) {
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...listFiles(p));
    else if (entry.isFile()) out.push(p);
  }
  return out.sort();
}

/** DOS date/time for a fixed timestamp → reproducible archives. */
const DOS_TIME = 0;
const DOS_DATE = ((2024 - 1980) << 9) | (1 << 5) | 1;

/**
 * Zip `srcDir` (dotfiles such as CEP's `.debug` included) with every entry under `prefix/`.
 * Returns the archive bytes.
 */
export function zipDirectory(srcDir, prefix = '') {
  const locals = [];
  const centrals = [];
  let offset = 0;
  for (const file of listFiles(srcDir)) {
    const rel = relative(srcDir, file).split(sep).join('/');
    const name = Buffer.from(prefix ? `${prefix}/${rel}` : rel, 'utf8');
    const data = readFileSync(file);
    const deflated = deflateRawSync(data, { level: 9 });
    const useDeflate = deflated.length < data.length;
    const body = useDeflate ? deflated : data;
    const crc = crc32(data);

    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6); // UTF-8 names
    local.writeUInt16LE(useDeflate ? 8 : 0, 8);
    local.writeUInt16LE(DOS_TIME, 10);
    local.writeUInt16LE(DOS_DATE, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(body.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(name.length, 26);
    local.writeUInt16LE(0, 28);
    locals.push(local, name, body);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(0x031e, 4); // made by: UNIX, spec 3.0
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(useDeflate ? 8 : 0, 10);
    central.writeUInt16LE(DOS_TIME, 12);
    central.writeUInt16LE(DOS_DATE, 14);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(body.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(name.length, 28);
    central.writeUInt32LE((0o100644 << 16) >>> 0, 38); // -rw-r--r--
    central.writeUInt32LE(offset, 42);
    centrals.push(central, name);

    offset += local.length + name.length + body.length;
  }
  const centralBuf = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(centrals.length / 2, 8);
  end.writeUInt16LE(centrals.length / 2, 10);
  end.writeUInt32LE(centralBuf.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, centralBuf, end]);
}

export function fileInfo(path) {
  const buf = readFileSync(path);
  return { size: statSync(path).size, sha256: sha256(buf) };
}
