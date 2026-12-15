import { useCallback, useEffect, useMemo } from 'react';
import { useStore } from '../lib/store/createStore';
import { settingsStore, toast } from '../lib/store/stores';
import type { ReleaseInfo } from '../lib/update/release';
import { getUpdateSource, type UpdateSource } from '../lib/update/sources';
import { updateRunStore, updateStore } from '../lib/update/store';
import { availableUpdate, bannerUpdate, checkForUpdates, CURRENT_VERSION, dismissUpdate, installUpdate, resetUpdateRun, shouldAutoCheck } from '../lib/update/updater';
import { useHost } from './HostProvider';

/** Delay before the startup check, so it never competes with the first paint / host handshake. */
const STARTUP_DELAY_MS = 2500;

function mockReload(release: string | null) {
  resetUpdateRun();
  if (release) dismissUpdate(release);
  toast('info', 'Simulated reload', 'Browser mock mode — nothing was installed');
}

export function useUpdater() {
  const { host } = useHost();
  const state = useStore(updateStore);
  const run = useStore(updateRunStore);
  const source: UpdateSource = useMemo(() => getUpdateSource(host, CURRENT_VERSION, () => mockReload(updateRunStore.get().version)), [host]);

  const check = useCallback(
    async (manual = false) => {
      const r = await checkForUpdates(source);
      if (!manual) return r;
      if (r.status === 'available') toast('info', `Update available · v${r.release.version}`);
      else if (r.status === 'current') toast('success', 'You’re up to date', `v${CURRENT_VERSION} is the latest release`);
      else toast('error', 'Update check failed', r.error);
      return r;
    },
    [source],
  );

  const install = useCallback(
    async (release: ReleaseInfo) => {
      const r = await installUpdate(source, release);
      if (r === 'opened') toast('info', 'Opened the download page', 'Run the installer, then restart Premiere Pro');
      else if (r === 'error') toast('error', 'Update failed', updateRunStore.get().message ?? undefined);
      return r;
    },
    [source],
  );

  return {
    source,
    state,
    run,
    current: CURRENT_VERSION,
    available: availableUpdate(state),
    banner: bannerUpdate(state),
    check,
    install,
    dismiss: dismissUpdate,
    reload: () => source.reload(),
    reset: resetUpdateRun,
    openNotes: (release: ReleaseInfo) => source.openUrl(release.url),
  };
}

/** Rate-limited startup check. */
export function useAutoUpdateCheck(check: (manual?: boolean) => Promise<unknown>, enabled = true) {
  const auto = useStore(settingsStore).autoCheckUpdates;
  useEffect(() => {
    if (!enabled || !shouldAutoCheck(updateStore.get(), auto)) return;
    const id = window.setTimeout(() => {
      if (shouldAutoCheck(updateStore.get(), settingsStore.get().autoCheckUpdates)) void check(false);
    }, STARTUP_DELAY_MS);
    return () => window.clearTimeout(id);
  }, [enabled, auto, check]);
}
