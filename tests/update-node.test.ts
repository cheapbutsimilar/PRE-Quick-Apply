import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PassThrough } from 'node:stream';
import { afterAll, describe, expect, it } from 'vitest';
import { installWithNode, isDevInstall, UpdateError } from '../src/lib/update/nodeInstaller';
import { assetNames, type ReleaseInfo } from '../src/lib/update/release';

const nodeRequire = createRequire(import.meta.url);
const scratch = mkdtempSync(join(tmpdir(), 'pqa-node-'));
afterAll(() => rmSync(scratch, { recursive: true, force: true }));

const VERSION = '9.0.0';
const names = assetNames(VERSION);
const BASE = 'https://github.com/cheapbutsimilar/PRE-Quick-Apply/releases/download/v9.0.0';
const installerBytes = Buffer.from('MZ fake installer payload '.repeat(100));
const sha = (b: Buffer) => createHash('sha256').update(b).digest('hex');

function release(): ReleaseInfo {
  return {
    version: VERSION,
    tag: 'v9.0.0',
    name: 'v9',
    notes: '',
    url: 'https://github.com/cheapbutsimilar/PRE-Quick-Apply/releases/tag/v9.0.0',
    publishedAt: '',
    prerelease: false,
    installer: { name: names.installer, url: `${BASE}/${names.installer}`, size: installerBytes.length },
    cep: { name: names.cep, url: `${BASE}/${names.cep}`, size: 1 },
    manifest: { name: 'latest.json', url: `${BASE}/latest.json`, size: 1 },
  };
}

/** A fake Node `require` for a Windows CEP panel: GitHub-style redirects, real fs/crypto. */
function fakeWindows(opts: { manifestSha?: string; exitCode?: number } = {}) {
  const requests: string[] = [];
  const runs: { file: string; args: string[] }[] = [];
  const routes: Record<string, { status: number; body?: Buffer; location?: string }> = {
    [`${BASE}/${names.installer}`]: { status: 302, location: 'https://objects.example/installer' },
    'https://objects.example/installer': { status: 200, body: installerBytes },
    [`${BASE}/latest.json`]: { status: 302, location: 'https://objects.example/latest' },
    'https://objects.example/latest': {
      status: 200,
      body: Buffer.from(JSON.stringify({ version: VERSION, assets: { installer: { name: names.installer, sha256: opts.manifestSha ?? sha(installerBytes) } } })),
    },
  };
  const https = {
    get(url: string, _o: unknown, cb: (res: unknown) => void) {
      requests.push(url);
      const route = routes[url] ?? { status: 404 };
      const res = Object.assign(new PassThrough(), {
        statusCode: route.status,
        headers: { location: route.location, 'content-length': route.body ? String(route.body.length) : undefined },
      });
      queueMicrotask(() => {
        cb(res);
        res.end(route.body ?? Buffer.alloc(0));
      });
      return { on: () => undefined, setTimeout: () => undefined };
    },
  };
  const os = { platform: () => 'win32', tmpdir: () => scratch };
  const child_process = {
    execFile(file: string, args: string[], _o: unknown, cb: (err: (Error & { code?: number }) | null) => void) {
      runs.push({ file, args });
      const code = opts.exitCode ?? 0;
      queueMicrotask(() => cb(code ? Object.assign(new Error('exit'), { code }) : null));
    },
  };
  const req = (id: string) => ({ https, os, child_process })[id as 'https'] ?? nodeRequire(id);
  return { req, requests, runs };
}

function extensionDir(name = 'ext-' + Math.random().toString(36).slice(2)) {
  const dir = join(scratch, 'extensions', name);
  mkdirSync(join(dir, 'CSXS'), { recursive: true });
  return dir;
}

describe('in-panel installer (CEP / Node)', () => {
  it('Windows: follows redirects, verifies SHA-256 from latest.json, runs the installer silently', async () => {
    const { req, requests, runs } = fakeWindows();
    const steps: string[] = [];
    await installWithNode(req, release(), extensionDir(), (s) => steps.push(s));
    expect(requests).toEqual([`${BASE}/latest.json`, 'https://objects.example/latest', `${BASE}/${names.installer}`, 'https://objects.example/installer']);
    expect(runs).toHaveLength(1);
    expect(runs[0].file).toBe(join(scratch, 'PRE-Quick-Apply-update', VERSION, names.installer));
    expect(runs[0].args).toEqual(['/S']);
    expect(steps[0]).toBe('downloading');
    expect(steps[steps.length - 1]).toBe('installing');
  });

  it('refuses to run a download whose checksum does not match', async () => {
    const { req, runs } = fakeWindows({ manifestSha: 'f'.repeat(64) });
    await expect(installWithNode(req, release(), extensionDir(), () => undefined)).rejects.toMatchObject({ code: 'CHECKSUM' });
    expect(runs).toHaveLength(0);
  });

  it('never runs a release without a checksum manifest', async () => {
    const { req, runs } = fakeWindows();
    await expect(installWithNode(req, { ...release(), manifest: undefined }, extensionDir(), () => undefined)).rejects.toMatchObject({ code: 'CHECKSUM' });
    expect(runs).toHaveLength(0);
  });

  it('reports a failing installer exit code', async () => {
    const { req } = fakeWindows({ exitCode: 2 });
    await expect(installWithNode(req, release(), extensionDir(), () => undefined)).rejects.toThrow(/exit 2/);
  });

  it('never overwrites a dev checkout (npm run link)', async () => {
    const checkout = join(scratch, 'checkout');
    mkdirSync(join(checkout, 'src'), { recursive: true });
    mkdirSync(join(checkout, 'dist', 'CSXS'), { recursive: true });
    writeFileSync(join(checkout, 'package.json'), '{}');
    const link = join(scratch, 'extensions', 'PRE-Quick-Apply-link');
    mkdirSync(join(scratch, 'extensions'), { recursive: true });
    symlinkSync(join(checkout, 'dist'), link, process.platform === 'win32' ? 'junction' : 'dir');

    expect(isDevInstall(nodeRequire, link)).toBe(true);
    expect(isDevInstall(nodeRequire, join(checkout, 'dist'))).toBe(true);
    expect(isDevInstall(nodeRequire, extensionDir())).toBe(false);

    const { req, runs } = fakeWindows();
    const err = await installWithNode(req, release(), link, () => undefined).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(UpdateError);
    expect((err as UpdateError).code).toBe('DEV_INSTALL');
    expect(runs).toHaveLength(0);
  });

  it('errors clearly when the release has no Windows installer', async () => {
    const { req } = fakeWindows();
    await expect(installWithNode(req, { ...release(), installer: undefined, manifest: undefined }, extensionDir(), () => undefined)).rejects.toMatchObject({ code: 'NO_ASSET' });
  });
});
