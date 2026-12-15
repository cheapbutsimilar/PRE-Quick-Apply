import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../src/App';
import { HostProvider } from '../src/app/HostProvider';
import { createMockAdapter, resetMockProject } from '../src/lib/host/mockAdapter';
import { settingsStore } from '../src/lib/store/stores';
import { assetNames, notesExcerpt, parseGitHubRelease, RELEASES_API, withManifestChecksums, type ReleaseInfo } from '../src/lib/update/release';
import { createMockUpdateSource, downloadUrlFor, fetchLatestFromGitHub, simulatedNextVersion, simulatedRelease, type UpdateSource } from '../src/lib/update/sources';
import { IDLE_RUN, INITIAL_UPDATE_STATE, updateRunStore, updateStore } from '../src/lib/update/store';
import { availableUpdate, bannerUpdate, CHECK_INTERVAL_MS, checkForUpdates, CURRENT_VERSION, dismissUpdate, installUpdate, shouldAutoCheck } from '../src/lib/update/updater';
import pkg from '../package.json';

const REPO_DL = 'https://github.com/cheapbutsimilar/PRE-Quick-Apply/releases/download';

function ghRelease(version: string, extra: Record<string, unknown> = {}) {
  const n = assetNames(version);
  return {
    tag_name: `v${version}`,
    name: `PRE Quick Apply v${version}`,
    body: '## What’s changed\n- **Faster** search\n- Fix `diff` restore',
    html_url: `https://github.com/cheapbutsimilar/PRE-Quick-Apply/releases/tag/v${version}`,
    published_at: '2026-12-01T00:00:00Z',
    draft: false,
    prerelease: false,
    assets: [n.installer, n.cep, n.uxp, n.manifest].map((name, i) => ({ name, browser_download_url: `${REPO_DL}/v${version}/${name}`, size: 1000 + i })),
    ...extra,
  };
}

function release(version: string): ReleaseInfo {
  return parseGitHubRelease(ghRelease(version));
}

function fakeSource(over: Partial<UpdateSource> = {}): UpdateSource {
  return {
    mode: 'inline',
    fetchLatest: async () => release('9.0.0'),
    install: async (_r, onProgress) => {
      onProgress('downloading', 0.5);
      onProgress('installing', null);
      return 'installed';
    },
    reload: () => undefined,
    openUrl: () => undefined,
    ...over,
  };
}

beforeEach(() => {
  updateStore.reset();
  updateRunStore.set(IDLE_RUN);
  settingsStore.reset();
});

describe('release parsing', () => {
  it('the panel reports the package.json version', () => {
    expect(CURRENT_VERSION).toBe(pkg.version);
  });

  it('maps a GitHub release to installer / cep / latest.json assets', () => {
    const r = release('1.4.0');
    expect(r.version).toBe('1.4.0');
    expect(r.tag).toBe('v1.4.0');
    expect(r.installer?.url).toBe(`${REPO_DL}/v1.4.0/PRE-Quick-Apply_1.4.0_setup.exe`);
    expect(r.cep?.name).toBe('PRE-Quick-Apply_1.4.0_cep.zip');
    expect(r.manifest?.name).toBe('latest.json');
    expect(r.url).toContain('/releases/tag/v1.4.0');
  });

  it('rejects drafts and non-version tags; tolerates missing assets', () => {
    expect(() => parseGitHubRelease(ghRelease('1.0.0', { draft: true }))).toThrow(/draft/);
    expect(() => parseGitHubRelease({ tag_name: 'nightly' })).toThrow(/version/);
    expect(() => parseGitHubRelease(null)).toThrow();
    const bare = parseGitHubRelease({ tag_name: 'v2.0.0' });
    expect(bare.installer).toBeUndefined();
    expect(bare.url).toContain('/releases/tag/v2.0.0');
  });

  it('merges SHA-256 checksums from latest.json only when the version matches', () => {
    const r = release('1.4.0');
    const manifest = { version: '1.4.0', assets: { installer: { name: r.installer!.name, sha256: 'ABC' }, cep: { name: 'other.zip', sha256: 'def' } } };
    const merged = withManifestChecksums(r, manifest);
    expect(merged.installer?.sha256).toBe('abc');
    expect(merged.cep?.sha256).toBeUndefined();
    expect(() => withManifestChecksums(r, { ...manifest, version: '1.3.0' })).toThrow(/1\.3\.0/);
  });

  it('notesExcerpt strips markdown noise', () => {
    expect(notesExcerpt('## What’s changed\n\n- **Faster** search\n* `x`', 2)).toBe('What’s changed\nFaster search');
  });

  it('picks the installer on Windows and the zip elsewhere', () => {
    const r = release('1.4.0');
    expect(downloadUrlFor(r, 'Win32')).toBe(r.installer!.url);
    expect(downloadUrlFor(r, 'MacIntel')).toBe(r.cep!.url);
    expect(downloadUrlFor({ ...r, installer: undefined }, 'Win32')).toBe(r.url);
  });
});

describe('fetchLatestFromGitHub', () => {
  const res = (status: number, body: unknown = {}) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

  it('calls the releases/latest API', async () => {
    const f = vi.fn(async () => res(200, ghRelease('3.1.0')));
    await expect(fetchLatestFromGitHub(f)).resolves.toMatchObject({ version: '3.1.0' });
    expect(f).toHaveBeenCalledWith(RELEASES_API, expect.objectContaining({ headers: { Accept: 'application/vnd.github+json' } }));
    expect(RELEASES_API).toBe('https://api.github.com/repos/cheapbutsimilar/PRE-Quick-Apply/releases/latest');
  });

  it('turns HTTP failures into friendly errors', async () => {
    await expect(fetchLatestFromGitHub(async () => res(404))).rejects.toThrow(/No release/);
    await expect(fetchLatestFromGitHub(async () => res(403))).rejects.toThrow(/rate limit/);
    await expect(fetchLatestFromGitHub(async () => res(500))).rejects.toThrow(/500/);
    await expect(
      fetchLatestFromGitHub(async () => {
        throw new TypeError('Failed to fetch');
      }),
    ).rejects.toThrow(/reach GitHub/);
  });
});

describe('update-check state', () => {
  const now = 1_800_000_000_000;

  it('rate-limits automatic checks to once per 12 h', () => {
    expect(CHECK_INTERVAL_MS).toBe(12 * 3600 * 1000);
    expect(shouldAutoCheck({ lastCheckedAt: null }, true, now)).toBe(true);
    expect(shouldAutoCheck({ lastCheckedAt: null }, false, now)).toBe(false);
    expect(shouldAutoCheck({ lastCheckedAt: now - 3600_000 }, true, now)).toBe(false);
    expect(shouldAutoCheck({ lastCheckedAt: now - CHECK_INTERVAL_MS }, true, now)).toBe(true);
    expect(shouldAutoCheck({ lastCheckedAt: now + 3600_000 }, true, now)).toBe(true); // clock went backwards
  });

  it('records a newer release and shows the banner until dismissed', async () => {
    const r = await checkForUpdates(fakeSource(), { now, current: '1.0.0' });
    expect(r.status).toBe('available');
    const s = updateStore.get();
    expect(s.lastCheckedAt).toBe(now);
    expect(s.latest?.version).toBe('9.0.0');
    expect(availableUpdate(s, '1.0.0')?.version).toBe('9.0.0');
    expect(bannerUpdate(s, '1.0.0')?.version).toBe('9.0.0');
    dismissUpdate('9.0.0');
    expect(bannerUpdate(updateStore.get(), '1.0.0')).toBeNull();
    expect(availableUpdate(updateStore.get(), '1.0.0')).not.toBeNull(); // Settings still offers it
    expect(updateRunStore.get().phase).toBe('idle');
  });

  it('a dismissed version does not hide a newer one', () => {
    updateStore.set({ ...INITIAL_UPDATE_STATE, latest: release('9.1.0'), dismissed: '9.0.0' });
    expect(bannerUpdate(updateStore.get(), '1.0.0')?.version).toBe('9.1.0');
  });

  it('reports "current" when the latest release is not newer', async () => {
    const r = await checkForUpdates(fakeSource({ fetchLatest: async () => release('1.0.0') }), { now, current: '1.0.0' });
    expect(r.status).toBe('current');
    expect(bannerUpdate(updateStore.get(), '1.0.0')).toBeNull();
  });

  it('stores errors but still counts the attempt for rate limiting', async () => {
    const r = await checkForUpdates(fakeSource({ fetchLatest: async () => Promise.reject(new Error('offline')) }), { now });
    expect(r).toEqual({ status: 'error', error: 'offline' });
    expect(updateStore.get()).toMatchObject({ lastCheckedAt: now, error: 'offline' });
    expect(shouldAutoCheck(updateStore.get(), true, now + 1000)).toBe(false);
  });

  it('concurrent checks share one request', async () => {
    const fetchLatest = vi.fn(async () => release('9.0.0'));
    const src = fakeSource({ fetchLatest });
    await Promise.all([checkForUpdates(src), checkForUpdates(src), checkForUpdates(src)]);
    expect(fetchLatest).toHaveBeenCalledTimes(1);
  });

  it('persists across reloads (localStorage)', async () => {
    await checkForUpdates(fakeSource(), { now, current: '1.0.0' });
    expect(JSON.parse(localStorage.getItem('pqa:update')!)).toMatchObject({ lastCheckedAt: now, latest: { version: '9.0.0' } });
  });
});

describe('1-click install', () => {
  it('walks downloading → installing → installed', async () => {
    const phases: string[] = [];
    const unsub = updateRunStore.subscribe(() => phases.push(updateRunStore.get().phase));
    await expect(installUpdate(fakeSource(), release('9.0.0'))).resolves.toBe('installed');
    unsub();
    expect(phases).toEqual(['downloading', 'downloading', 'installing', 'installed']);
    expect(updateRunStore.get()).toMatchObject({ phase: 'installed', version: '9.0.0' });
  });

  it('preserves the reload prompt if a delayed check fires after installation', async () => {
    const fetchLatest = vi.fn(async () => release('10.0.0'));
    const source = fakeSource({ fetchLatest });
    await installUpdate(source, release('9.0.0'));
    await checkForUpdates(source);
    expect(fetchLatest).not.toHaveBeenCalled();
    expect(updateRunStore.get()).toMatchObject({ phase: 'installed', version: '9.0.0' });
  });

  it('a browser hand-off returns to idle', async () => {
    await expect(installUpdate(fakeSource({ install: async () => 'opened' }), release('9.0.0'))).resolves.toBe('opened');
    expect(updateRunStore.get().phase).toBe('idle');
  });

  it('failures surface the message', async () => {
    const src = fakeSource({ install: async () => Promise.reject(new Error('Checksum mismatch')) });
    await expect(installUpdate(src, release('9.0.0'))).resolves.toBe('error');
    expect(updateRunStore.get()).toMatchObject({ phase: 'error', message: 'Checksum mismatch' });
  });

  it('ignores a second click while an install is running', async () => {
    let finish!: () => void;
    const install = vi.fn(() => new Promise<'installed'>((r) => (finish = () => r('installed'))));
    const src = fakeSource({ install });
    const first = installUpdate(src, release('9.0.0'));
    await expect(installUpdate(src, release('9.0.0'))).resolves.toBe('error');
    finish();
    await expect(first).resolves.toBe('installed');
    expect(install).toHaveBeenCalledTimes(1);
  });

  it('mock mode simulates a newer release and an install', async () => {
    expect(simulatedNextVersion('1.0.0')).toBe('1.1.0');
    expect(simulatedNextVersion('2.9.3')).toBe('2.10.0');
    expect(simulatedRelease('1.0.0').installer?.name).toBe('PRE-Quick-Apply_1.1.0_setup.exe');
    const src = createMockUpdateSource('1.0.0', { delayMs: 0 });
    expect(src.mode).toBe('simulated');
    expect((await checkForUpdates(src, { current: '1.0.0' })).status).toBe('available');
    await expect(installUpdate(src, updateStore.get().latest!)).resolves.toBe('installed');
  });
});

describe('update banner (UI, mock mode)', () => {
  afterEach(() => vi.useRealTimers());

  function renderPanel() {
    resetMockProject();
    render(
      <HostProvider host={createMockAdapter({ latency: 0 })}>
        <App />
      </HostProvider>,
    );
  }

  it('shows a newer release with Notes / Update / dismiss', () => {
    updateStore.set({ ...INITIAL_UPDATE_STATE, lastCheckedAt: Date.now(), latest: release('99.0.0') });
    renderPanel();
    const banner = screen.getByRole('region', { name: 'Update' });
    expect(banner.textContent).toContain('v99.0.0 available');
    expect(screen.getByRole('button', { name: 'Notes' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss update' }));
    expect(updateStore.get().dismissed).toBe('99.0.0');
  });

  it('stays hidden when up to date', () => {
    updateStore.set({ ...INITIAL_UPDATE_STATE, lastCheckedAt: Date.now(), latest: release(CURRENT_VERSION) });
    renderPanel();
    expect(screen.queryByRole('region', { name: 'Update' })).toBeNull();
  });

  it('1-click Update runs the simulated install and offers a reload', async () => {
    updateStore.set({ ...INITIAL_UPDATE_STATE, lastCheckedAt: Date.now(), latest: release('99.0.0') });
    renderPanel();
    fireEvent.click(screen.getByRole('button', { name: 'Update' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Reload panel' })).toBeTruthy(), { timeout: 5000 });
    fireEvent.click(screen.getByRole('button', { name: 'Reload panel' }));
    await waitFor(() => expect(screen.queryByRole('region', { name: 'Update' })).toBeNull());
    expect(updateRunStore.get().phase).toBe('idle');
  });

  it('auto-checks on startup when due (mock feed) and not when disabled', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    renderPanel();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(4000);
    });
    expect(updateStore.get().latest?.version).toBe(simulatedNextVersion(CURRENT_VERSION));
    expect(screen.getByRole('region', { name: 'Update' })).toBeTruthy();
  });

  it('does not auto-check when the setting is off', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    settingsStore.set((s) => ({ ...s, autoCheckUpdates: false }));
    renderPanel();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(4000);
    });
    expect(updateStore.get().lastCheckedAt).toBeNull();
  });
});
