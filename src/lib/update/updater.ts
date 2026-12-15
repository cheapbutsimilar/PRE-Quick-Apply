import { isNewerVersion, normalizeVersion } from './version';
import type { ReleaseInfo } from './release';
import { IDLE_RUN, updateRunStore, updateStore, type UpdateState } from './store';
import type { UpdateSource } from './sources';

/** Automatic checks run at most this often (manual "Check now" ignores it). */
export const CHECK_INTERVAL_MS = 12 * 60 * 60 * 1000;

export const CURRENT_VERSION: string = normalizeVersion(__PQA_VERSION__) ?? '0.0.0';

export function shouldAutoCheck(state: Pick<UpdateState, 'lastCheckedAt'>, enabled: boolean, now = Date.now(), interval = CHECK_INTERVAL_MS): boolean {
  if (!enabled) return false;
  if (state.lastCheckedAt === null) return true;
  // A clock that went backwards should not block checks forever.
  return now - state.lastCheckedAt >= interval || now < state.lastCheckedAt;
}

/** The latest release if it is newer than the running version. */
export function availableUpdate(state: Pick<UpdateState, 'latest'>, current = CURRENT_VERSION): ReleaseInfo | null {
  return state.latest && isNewerVersion(state.latest.version, current) ? state.latest : null;
}

/** What the banner should show: a newer release the user has not dismissed. */
export function bannerUpdate(state: Pick<UpdateState, 'latest' | 'dismissed'>, current = CURRENT_VERSION): ReleaseInfo | null {
  const u = availableUpdate(state, current);
  return u && state.dismissed !== u.version ? u : null;
}

export type CheckResult = { status: 'available'; release: ReleaseInfo } | { status: 'current'; release: ReleaseInfo } | { status: 'error'; error: string };

let inflight: Promise<CheckResult> | null = null;

/** Ask the source for the latest release and record the result. Concurrent calls share one request. */
export function checkForUpdates(source: Pick<UpdateSource, 'fetchLatest'>, opts: { now?: number; current?: string } = {}): Promise<CheckResult> {
  if (inflight) return inflight;
  const now = opts.now ?? Date.now();
  const current = opts.current ?? CURRENT_VERSION;
  const run = updateRunStore.get();
  if (run.phase === 'downloading' || run.phase === 'installing' || run.phase === 'installed') {
    return Promise.resolve({ status: 'error', error: 'Finish the update and reload before checking again.' });
  }
  updateRunStore.set({ ...IDLE_RUN, phase: 'checking' });
  inflight = (async (): Promise<CheckResult> => {
    try {
      const release = await Promise.resolve().then(() => source.fetchLatest());
      updateStore.set((s) => ({ ...s, lastCheckedAt: now, latest: release, error: null }));
      return isNewerVersion(release.version, current) ? { status: 'available', release } : { status: 'current', release };
    } catch (e) {
      const error = e instanceof Error ? e.message : String(e);
      updateStore.set((s) => ({ ...s, lastCheckedAt: now, error }));
      return { status: 'error', error };
    } finally {
      updateRunStore.set((r) => (r.phase === 'checking' ? IDLE_RUN : r));
      inflight = null;
    }
  })();
  return inflight;
}

export function dismissUpdate(version: string): void {
  updateStore.set((s) => ({ ...s, dismissed: version }));
}

export type InstallResult = 'installed' | 'opened' | 'error';

/** 1-click update: download + install (or hand off to the browser when the panel can't). */
export async function installUpdate(source: UpdateSource, release: ReleaseInfo): Promise<InstallResult> {
  const phase = updateRunStore.get().phase;
  if (phase !== 'idle' && phase !== 'error') return 'error';
  updateRunStore.set({ phase: 'downloading', progress: 0, version: release.version, message: null });
  try {
    const outcome = await source.install(release, (step, progress) => {
      updateRunStore.set((r) => ({ ...r, phase: step, progress: progress ?? null }));
    });
    if (outcome === 'opened') {
      updateRunStore.set(IDLE_RUN);
      return 'opened';
    }
    updateRunStore.set({ phase: 'installed', progress: 1, version: release.version, message: null });
    return 'installed';
  } catch (e) {
    updateRunStore.set({ phase: 'error', progress: null, version: release.version, message: e instanceof Error ? e.message : String(e) });
    return 'error';
  }
}

export function resetUpdateRun(): void {
  updateRunStore.set(IDLE_RUN);
}
