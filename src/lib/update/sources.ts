import { CSInterface, SystemPath } from '../host/csinterface';
import type { HostAdapter } from '../host/types';
import { getNodeRequire, installWithNode, UpdateError, type ProgressFn } from './nodeInstaller';
import { assetNames, parseGitHubRelease, RELEASES_API, RELEASES_PAGE, type ReleaseInfo } from './release';
import { parseVersion } from './version';

/**
 * Where updates come from and how they are applied, per runtime:
 *   inline     CEP with Node — download + silent install inside the panel, then reload
 *   external   UXP / CEP without Node / dev checkout — open the download in the browser
 *   simulated  browser mock mode — fake release + fake progress to preview the UI
 */
export type InstallMode = 'inline' | 'external' | 'simulated';

export interface UpdateSource {
  mode: InstallMode;
  fetchLatest(): Promise<ReleaseInfo>;
  /** 'installed' → ask the user to reload; 'opened' → handed off to the browser. */
  install(release: ReleaseInfo, onProgress: ProgressFn): Promise<'installed' | 'opened'>;
  reload(): void;
  openUrl(url: string): void;
}

type FetchFn = (input: string, init?: RequestInit) => Promise<Response>;

/** GitHub `releases/latest` (CORS-enabled, 60 req/h unauthenticated — we use ≤ 2/day). */
export async function fetchLatestFromGitHub(fetchFn: FetchFn = (i, init) => fetch(i, init)): Promise<ReleaseInfo> {
  let res: Response;
  try {
    res = await fetchFn(RELEASES_API, { headers: { Accept: 'application/vnd.github+json' }, cache: 'no-store' });
  } catch {
    throw new Error('Could not reach GitHub — check your connection.');
  }
  if (res.status === 404) throw new Error('No release published yet.');
  if (res.status === 403 || res.status === 429) throw new Error('GitHub rate limit reached — try again later.');
  if (!res.ok) throw new Error(`GitHub responded ${res.status}.`);
  return parseGitHubRelease(await res.json());
}

export function openExternal(url: string): void {
  const w = window as unknown as {
    cep?: { util?: { openURLInDefaultBrowser?: (u: string) => void } };
    require?: (id: string) => { shell?: { openExternal?: (u: string) => void } };
  };
  try {
    if (w.cep?.util?.openURLInDefaultBrowser) return w.cep.util.openURLInDefaultBrowser(url);
  } catch {
    /* fall through */
  }
  try {
    const uxp = typeof w.require === 'function' ? w.require('uxp') : null;
    if (uxp?.shell?.openExternal) return void uxp.shell.openExternal(url);
  } catch {
    /* fall through */
  }
  window.open(url, '_blank', 'noopener');
}

/** Best download for this OS when the panel can't install by itself. */
export function downloadUrlFor(release: ReleaseInfo, platform = typeof navigator !== 'undefined' ? navigator.platform : ''): string {
  const win = /win/i.test(platform);
  return (win ? release.installer?.url : release.cep?.url) ?? release.url;
}

function createCepSource(): UpdateSource {
  const req = getNodeRequire();
  const cs = new CSInterface();
  return {
    mode: req ? 'inline' : 'external',
    fetchLatest: () => fetchLatestFromGitHub(),
    async install(release, onProgress) {
      if (!req) {
        openExternal(downloadUrlFor(release));
        return 'opened';
      }
      try {
        await installWithNode(req, release, cs.getSystemPath(SystemPath.EXTENSION), onProgress);
        return 'installed';
      } catch (e) {
        if (e instanceof UpdateError && e.code === 'DEV_INSTALL') {
          openExternal(release.url);
          return 'opened';
        }
        throw e;
      }
    },
    reload() {
      // Drop the old ExtendScript host so the reloaded panel $.evalFile()s the new jsx/host.jsx.
      void cs.evalScript('try { PQA = undefined; } catch (e) {}').finally(() => window.location.reload());
    },
    openUrl: openExternal,
  };
}

function createExternalSource(): UpdateSource {
  return {
    mode: 'external',
    fetchLatest: () => fetchLatestFromGitHub(),
    async install(release) {
      openExternal(release.url);
      return 'opened';
    },
    reload: () => window.location.reload(),
    openUrl: openExternal,
  };
}

/** Next minor version — the fake "latest release" in browser mock mode. */
export function simulatedNextVersion(current: string): string {
  const v = parseVersion(current) ?? { major: 1, minor: 0 };
  return `${v.major}.${v.minor + 1}.0`;
}

export function simulatedRelease(current: string): ReleaseInfo {
  const version = simulatedNextVersion(current);
  const names = assetNames(version);
  const tag = `v${version}`;
  const dl = (name: string) => ({ name, url: `${RELEASES_PAGE}/download/${tag}/${name}`, size: 2_400_000 });
  return {
    version,
    tag,
    name: `PRE Quick Apply ${tag}`,
    notes: '## What’s changed\n- Simulated release (browser mock mode)\n- Nothing is downloaded or installed',
    url: `${RELEASES_PAGE}/tag/${tag}`,
    publishedAt: new Date().toISOString(),
    prerelease: false,
    installer: dl(names.installer),
    cep: dl(names.cep),
  };
}

export function createMockUpdateSource(current: string, opts: { delayMs?: number; onReload?: () => void } = {}): UpdateSource {
  const delay = opts.delayMs ?? 450;
  const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
  return {
    mode: 'simulated',
    async fetchLatest() {
      await sleep(delay);
      return simulatedRelease(current);
    },
    async install(_release, onProgress) {
      const steps = 8;
      for (let i = 0; i <= steps; i++) {
        onProgress('downloading', i / steps);
        await sleep(delay / 3);
      }
      onProgress('installing', null);
      await sleep(delay);
      return 'installed';
    },
    reload: () => opts.onReload?.(),
    openUrl: openExternal,
  };
}

const cache = new WeakMap<HostAdapter, UpdateSource>();

export function getUpdateSource(host: HostAdapter, current: string, onMockReload?: () => void): UpdateSource {
  let s = cache.get(host);
  if (!s) {
    s = host.kind === 'cep' ? createCepSource() : host.kind === 'mock' ? createMockUpdateSource(current, { onReload: onMockReload }) : createExternalSource();
    cache.set(host, s);
  }
  return s;
}
