import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { inflateRawSync } from 'node:zlib';
import { afterAll, describe, expect, it } from 'vitest';
import * as lib from '../scripts/release-lib.mjs';
import { assetNames } from '../src/lib/update/release';

const ROOT = resolve(import.meta.dirname, '..');
const read = (p: string) => readFileSync(join(ROOT, p), 'utf8');
const workflow = read('.github/workflows/release.yml');
const nsi = read('installer/pre-quick-apply.nsi');

const scratch = mkdtempSync(join(tmpdir(), 'pqa-release-'));
afterAll(() => rmSync(scratch, { recursive: true, force: true }));

/** Read a zip produced by zipDirectory back into { name → contents }. */
function unzip(buf: Buffer): Map<string, Buffer> {
  const out = new Map<string, Buffer>();
  let o = 0;
  while (buf.readUInt32LE(o) === 0x04034b50) {
    const method = buf.readUInt16LE(o + 8);
    const crc = buf.readUInt32LE(o + 14);
    const csize = buf.readUInt32LE(o + 18);
    const nlen = buf.readUInt16LE(o + 26);
    const xlen = buf.readUInt16LE(o + 28);
    const name = buf.subarray(o + 30, o + 30 + nlen).toString('utf8');
    const body = buf.subarray(o + 30 + nlen + xlen, o + 30 + nlen + xlen + csize);
    const data = method === 8 ? inflateRawSync(body) : Buffer.from(body);
    expect(lib.crc32(data), `crc of ${name}`).toBe(crc);
    out.set(name, data);
    o += 30 + nlen + xlen + csize;
  }
  expect(buf.readUInt32LE(o)).toBe(0x02014b50); // central directory follows
  return out;
}

function hasMakensis(): boolean {
  try {
    execFileSync('makensis', ['-VERSION'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

describe('release helpers (scripts/release-lib.mjs)', () => {
  it('asset names match the in-panel updater', () => {
    expect(lib.assetNames('1.2.3')).toEqual(assetNames('1.2.3'));
    expect(lib.assetNames('1.2.3')).toEqual({
      installer: 'PRE-Quick-Apply_1.2.3_setup.exe',
      cep: 'PRE-Quick-Apply_1.2.3_cep.zip',
      uxp: 'PRE-Quick-Apply_1.2.3_uxp.zip',
      manifest: 'latest.json',
    });
  });

  it('versionFromTag accepts v-tags and rejects junk', () => {
    expect(lib.versionFromTag('v1.2.3')).toBe('1.2.3');
    expect(lib.versionFromTag('refs/tags/v2.0.0-rc.1')).toBe('2.0.0-rc.1');
    expect(() => lib.versionFromTag('v1.2')).toThrow();
    expect(() => lib.versionFromTag('release-1')).toThrow();
  });

  it('builds latest.json with download URLs and checksums', () => {
    const m = lib.buildLatestManifest({
      version: '1.2.3',
      repo: 'owner/repo',
      notes: 'Notes',
      publishedAt: '2026-01-01T00:00:00.000Z',
      assets: { installer: { name: 'PRE-Quick-Apply_1.2.3_setup.exe', size: 10, sha256: 'aa' } },
    });
    expect(m).toEqual({
      name: 'PRE Quick Apply',
      version: '1.2.3',
      tag: 'v1.2.3',
      publishedAt: '2026-01-01T00:00:00.000Z',
      notes: 'Notes',
      releaseUrl: 'https://github.com/owner/repo/releases/tag/v1.2.3',
      assets: { installer: { name: 'PRE-Quick-Apply_1.2.3_setup.exe', url: 'https://github.com/owner/repo/releases/download/v1.2.3/PRE-Quick-Apply_1.2.3_setup.exe', size: 10, sha256: 'aa' } },
    });
  });

  it('crc32 matches the standard check value', () => {
    expect(lib.crc32(Buffer.from('123456789'))).toBe(0xcbf43926);
  });

  it('zipDirectory keeps dotfiles (CEP .debug) and nests under a prefix, reproducibly', () => {
    const src = join(scratch, 'ext');
    mkdirSync(join(src, 'CSXS'), { recursive: true });
    writeFileSync(join(src, '.debug'), '<ExtensionList/>');
    writeFileSync(join(src, 'CSXS', 'manifest.xml'), '<x>'.repeat(500));
    writeFileSync(join(src, 'index.html'), 'ö'.repeat(3));
    const zip = lib.zipDirectory(src, 'PRE-Quick-Apply');
    const files = unzip(zip);
    expect([...files.keys()].sort()).toEqual(['PRE-Quick-Apply/.debug', 'PRE-Quick-Apply/CSXS/manifest.xml', 'PRE-Quick-Apply/index.html']);
    expect(files.get('PRE-Quick-Apply/CSXS/manifest.xml')!.toString()).toBe('<x>'.repeat(500));
    expect(files.get('PRE-Quick-Apply/index.html')!.toString()).toBe('ööö');
    expect(lib.sha256(lib.zipDirectory(src, 'PRE-Quick-Apply'))).toBe(lib.sha256(zip));
  });
});

describe('release workflow (.github/workflows/release.yml)', () => {
  it('triggers on v* tags and manual dispatch', () => {
    expect(workflow).toMatch(/on:\s*\n\s+push:\s*\n\s+tags:\s*\n\s+- 'v\*'/);
    expect(workflow).toMatch(/\n {2}workflow_dispatch:/);
    expect(workflow).toMatch(/permissions:\s*\n\s+contents: write/);
  });

  it('typechecks, tests and builds CEP + UXP before packaging', () => {
    const order = ['npm ci', 'npx tsc -b', 'npm test', 'npm run build\n', 'npm run build:uxp', 'apt-get install -y -qq nsis', 'scripts/release.mjs package', 'gh release create', 'scripts/release.mjs manifest', 'gh release upload'];
    let last = -1;
    for (const step of order) {
      const at = workflow.indexOf(step);
      expect(at, step).toBeGreaterThan(last);
      last = at;
    }
    expect(workflow).toContain('--require-installer');
  });

  it('uploads the installer, the CEP zip and latest.json', () => {
    expect(workflow).toContain('release/PRE-Quick-Apply_${VERSION}_setup.exe');
    expect(workflow).toContain('release/PRE-Quick-Apply_${VERSION}_cep.zip');
    expect(workflow).toContain('release/latest.json');
  });

  it('stamps the tag version into package.json before building', () => {
    expect(workflow).toMatch(/npm version "\$\{\{ steps\.v\.outputs\.version \}\}" --no-git-tag-version/);
    expect(workflow.indexOf('npm version')).toBeLessThan(workflow.indexOf('npm run build\n'));
  });

  it('package.json exposes the release scripts', () => {
    const pkg = JSON.parse(read('package.json')) as { scripts: Record<string, string> };
    expect(pkg.scripts['release:package']).toBe('node scripts/release.mjs package');
    expect(pkg.scripts['release:manifest']).toBe('node scripts/release.mjs manifest');
  });
});

describe('Windows installer (installer/pre-quick-apply.nsi)', () => {
  it('installs per-user into the CEP extensions folder without UAC', () => {
    expect(nsi).toContain('RequestExecutionLevel user');
    expect(nsi).toContain('!define EXT_ROOT      "$APPDATA\\Adobe\\CEP\\extensions"');
    expect(nsi).toContain('InstallDir "${EXT_ROOT}\\${APP_ID}"');
    expect(nsi).toContain('!define APP_ID        "PRE-Quick-Apply"');
    expect(nsi).toContain('File /r "${SRC_DIR}\\*.*"');
  });

  it('replaces the previous version cleanly, unlinking (never following) dev junctions', () => {
    expect(nsi).toMatch(/!insertmacro RemoveExtensionDir "\$INSTDIR"[\s\S]*SetOutPath "\$INSTDIR"/);
    expect(nsi).toContain('RemoveExtensionDir "${EXT_ROOT}\\${BUNDLE_ID}"');
    expect(nsi).toMatch(/FILE_ATTRIBUTE_REPARSE_POINT[\s\S]*RMDir "\$\{DIR\}"[\s\S]*RMDir \/r "\$\{DIR\}"/);
  });

  it('enables PlayerDebugMode for CSXS 10, 11 and 12 (HKCU)', () => {
    for (const v of [9, 10, 11, 12, 13]) {
      expect(nsi).toMatch(new RegExp(`WriteRegStr HKCU "Software\\\\Adobe\\\\CSXS\\.${v}"\\s+"PlayerDebugMode" "1"`));
    }
  });

  it('registers an uninstaller with a quiet (/S) variant', () => {
    expect(nsi).toContain('WriteUninstaller "$INSTDIR\\uninstall.exe"');
    expect(nsi).toContain('Section "Uninstall"');
    expect(nsi).toContain('"QuietUninstallString" \'"$INSTDIR\\uninstall.exe" /S\'');
    expect(nsi).toContain('Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\${APP_ID}');
  });

  it.skipIf(!hasMakensis())('compiles with makensis (warnings are errors)', () => {
    const src = join(scratch, 'dist');
    mkdirSync(join(src, 'CSXS'), { recursive: true });
    writeFileSync(join(src, 'CSXS', 'manifest.xml'), '<ExtensionManifest/>');
    writeFileSync(join(src, '.debug'), '<ExtensionList/>');
    writeFileSync(join(src, 'index.html'), '<!doctype html>');
    const out = join(scratch, 'PRE-Quick-Apply_9.9.9_setup.exe');
    execFileSync('makensis', ['-V1', '-WX', '-DVERSION=9.9.9', `-DSRC_DIR=${src}`, `-DOUT_FILE=${out}`, join(ROOT, 'installer', 'pre-quick-apply.nsi')]);
    const exe = readFileSync(out);
    expect(exe.subarray(0, 2).toString()).toBe('MZ');
    expect(statSync(out).size).toBeGreaterThan(30_000);
  });
});

describe('extension menus', () => {
  it('ships one compact modeless CEP window with Node for the updater, and one matching UXP panel', () => {
    const xml = new DOMParser().parseFromString(read('CSXS/manifest.xml'), 'application/xml');
    const ids = ['com.prequickapply.panel.main', 'com.prequickapply.panel.launcher'];
    for (const list of ['ExtensionList', 'DispatchInfoList']) {
      expect(Array.from(xml.querySelectorAll(`${list} > Extension`), (el) => el.getAttribute('Id'))).toEqual(ids);
    }
    expect(xml.querySelector('ExtensionList > Extension')?.getAttribute('Id')).toBe('com.prequickapply.panel.main');
    expect([...xml.querySelectorAll('Menu')].map((node) => node.textContent)).toEqual(['PRE Quick Apply']);
    expect(xml.querySelector('Type')?.textContent).toBe('Modeless');
    expect(xml.querySelector('Size > Width')?.textContent).toBe('400');
    expect(xml.querySelector('Size > Height')?.textContent).toBe('194');
    const [main, launcher] = xml.querySelectorAll('DispatchInfoList > Extension');
    expect(main.querySelector('StartOn')).toBeNull();
    expect(launcher.querySelector('Type')?.textContent).toBe('Custom');
    expect(launcher.querySelector('AutoVisible')?.textContent).toBe('false');
    expect(launcher.querySelector('Menu, ScriptPath')).toBeNull();
    expect(launcher.querySelector('StartOn')?.textContent).toContain('com.adobe.csxs.events.ApplicationActivate');
    expect(launcher.querySelector('StartOn')?.textContent).toContain('com.prequickapply.hotkey.sync');
    expect(launcher.querySelector('CEFCommandLine')?.textContent).toContain('--enable-nodejs');
    expect(xml.querySelector('CEFCommandLine')?.textContent).toContain('--enable-nodejs');
    expect(read('.debug')).not.toContain('.palette');
    const { entrypoints } = JSON.parse(read('uxp/manifest.json'));
    expect(entrypoints).toEqual([expect.objectContaining({ type: 'panel', label: { default: 'PRE Quick Apply' } })]);
  });
});
