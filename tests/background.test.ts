import { afterEach, expect, it, vi } from 'vitest';
import { EventEmitter } from 'node:events';
import * as path from 'node:path';
import { eligibleInstaller, startUpdates, backgroundStatus } from '../src/lib/update/background';
import { assetNames, RELEASES_PAGE } from '../src/lib/update/release';
import { installWithNode } from '../src/lib/update/nodeInstaller';
import { fetchLatestFromGitHub } from '../src/lib/update/sources';
import { settingsStore, updateSettings } from '../src/lib/store/stores';
import type { AdobeCEPNative } from '../src/lib/host/csinterface';

vi.mock('../src/lib/update/sources', () => ({ fetchLatestFromGitHub: vi.fn() }));
vi.mock('../src/lib/update/nodeInstaller', () => ({
  installWithNode: vi.fn(),
  getNodeRequire: () => (id: string) => ({ fs, path })[id],
}));
const files = new Map<string, string>();
const fs = { existsSync: files.has.bind(files), readFileSync: files.get.bind(files),
  writeFileSync: files.set.bind(files), mkdirSync: vi.fn(), unlinkSync: files.delete.bind(files) };
const names = assetNames('9.0.0');
const asset = (name: string) => ({ name, size: 1, url: RELEASES_PAGE + '/download/v9.0.0/' + name });
const release = { tag: 'v9.0.0', version: '9.0.0', name: '', notes: '', publishedAt: '', url: '', prerelease: false,
  manifest: asset(names.manifest), installer: asset(names.installer) };

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  settingsStore.reset();
  files.clear();
  vi.clearAllMocks();
});

it('restricts unattended installation to complete, newer official stable releases', () => {
  expect(eligibleInstaller(release)).toBe(true);
  expect(eligibleInstaller(release, '9.0.0')).toBe(false);
  expect(eligibleInstaller({ ...release, prerelease: true })).toBe(false);
  expect(eligibleInstaller({ ...release, manifest: undefined })).toBe(false);
  expect(eligibleInstaller({ ...release, installer: { ...release.installer, url: 'https://example.com' } })).toBe(false);
});

it('requires opt-in, survives closing search, and installs once per session', async () => {
  vi.useFakeTimers();
  const bus = new EventEmitter();
  const cep = {
    getExtensionId: () => 'test', getSystemPath: () => '/ext',
    addEventListener: bus.on.bind(bus), removeEventListener: bus.off.bind(bus),
    dispatchEvent: (e: { type: string }) => bus.emit(e.type, e),
  } as unknown as AdobeCEPNative;
  vi.stubGlobal('__adobe_cep__', cep);
  vi.mocked(fetchLatestFromGitHub).mockResolvedValue(release);
  const stop = startUpdates(cep, true);
  const close = startUpdates(cep, false);
  await vi.advanceTimersByTimeAsync(3000);
  expect(fetchLatestFromGitHub).not.toHaveBeenCalled();
  updateSettings({ autoInstallUpdates: true });
  close?.();
  await vi.advanceTimersByTimeAsync(3000);
  const reopen = startUpdates(cep, false);
  expect(backgroundStatus.get()).toContain('Installed v9.0.0');
  await vi.advanceTimersByTimeAsync(24 * 3600000);
  expect(installWithNode).toHaveBeenCalledOnce();
  updateSettings({ autoInstallUpdates: false });
  expect(files.size).toBe(0);
  reopen?.();
  stop?.();
});
