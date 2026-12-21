import { CSInterface, SystemPath, type AdobeCEPNative } from '../host/csinterface';
import { createStore } from '../store/createStore';
import { settingsStore } from '../store/stores';
import { getNodeRequire, installWithNode } from './nodeInstaller';
import { assetNames, RELEASES_PAGE, type ReleaseInfo } from './release';
import { fetchLatestFromGitHub } from './sources';
import { CHECK_INTERVAL_MS, CURRENT_VERSION, shouldAutoCheck } from './updater';
import { isNewerVersion } from './version';

const SYNC = 'com.prequickapply.updates.sync';
const STATUS = 'com.prequickapply.updates.status';
const LAST = 'pqa:lastAutoInstallCheck';
export const backgroundStatus = createStore('Waiting for the background launcher…');

export function eligibleInstaller(release: ReleaseInfo, current = CURRENT_VERSION) {
  const { version, tag, installer, manifest } = release;
  if (release.prerelease || !/^\d+\.\d+\.\d+$/.test(version) || tag !== 'v' + version || !isNewerVersion(version, current)) return false;
  const names = assetNames(version);
  const base = RELEASES_PAGE + '/download/' + tag + '/';
  return installer?.name === names.installer && installer.url === base + names.installer &&
    manifest?.name === names.manifest && manifest.url === base + names.manifest;
}

// The two CEP processes may have distinct localStorage. Share only consent,
// never a download URL or an executable path from another extension.
export function startUpdates(cep: AdobeCEPNative, background: boolean) {
  const req = getNodeRequire();
  if (!req) return;
  const cs = new CSInterface();
  const fs: typeof import('node:fs') = req('fs');
  const path: typeof import('node:path') = req('path');
  const dir = path.join(cs.getSystemPath(SystemPath.USER_DATA), 'PRE Quick Apply');
  const file = path.join(dir, 'auto-install');
  function send(type: string, data = '') {
    cep.dispatchEvent?.({ type, data, scope: 'APPLICATION', appId: 'PPRO', extensionId: cep.getExtensionId() });
  }
  if (!background) {
    let previous: boolean | undefined;
    const publish = () => {
      const s = settingsStore.get();
      const enabled = s.autoCheckUpdates === true && s.autoInstallUpdates === true;
      if (previous === enabled) return;
      try {
        if (enabled) {
          fs.mkdirSync(dir, { recursive: true });
          fs.writeFileSync(file, 'enabled');
        } else if (fs.existsSync(file)) fs.unlinkSync(file);
        previous = enabled;
        send(SYNC);
      } catch {
        backgroundStatus.set('Could not save the update preference. Check folder permissions.');
      }
    };
    const status = (e: unknown) => {
      const data = (e as { data: unknown }).data;
      if (typeof data === 'string') backgroundStatus.set(data);
    };
    cep.addEventListener?.(STATUS, status);
    publish();
    const unsubscribe = settingsStore.subscribe(publish);
    return () => { unsubscribe(); cep.removeEventListener?.(STATUS, status); };
  }

  let busy = false;
  let disposed = false;
  let installed = false;
  let timer: number | undefined;
  let message = 'Automatic installation enabled';
  const report = (next: string) => { message = next; send(STATUS, next); };
  const enabled = () => !disposed && fs.existsSync(file) && fs.readFileSync(file, 'utf8') === 'enabled';
  async function check() {
    if (busy || installed || disposed) return;
    busy = true;
    try {
      if (!enabled()) return;
      const last = Number(localStorage.getItem(LAST)) || null;
      if (!shouldAutoCheck({ lastCheckedAt: last }, true)) {
        timer = window.setTimeout(check, CHECK_INTERVAL_MS - (Date.now() - last!));
        return;
      }
      localStorage.setItem(LAST, String(Date.now()));
      timer = window.setTimeout(check, CHECK_INTERVAL_MS);
      report('Checking for stable updates…');
      const release = await fetchLatestFromGitHub();
      if (!enabled()) return;
      if (!isNewerVersion(release.version, CURRENT_VERSION)) return report('Up to date');
      if (!eligibleInstaller(release)) return report('Waiting for a complete stable release');
      report('Downloading update…');
      await installWithNode(req!, release, cs.getSystemPath(SystemPath.EXTENSION), (step) => {
        if (step === 'installing') {
          if (!enabled()) throw new Error('Automatic installation disabled');
          report('Installing update…');
        }
      });
      installed = true;
      report(`Installed v${release.version}. Restart Premiere to finish.`);
    } catch (error) {
      report('Automatic update failed · ' + (error instanceof Error ? error.message : String(error)));
    } finally {
      busy = false;
    }
  }
  function sync() {
    send(STATUS, message);
    if (busy || installed) return;
    window.clearTimeout(timer);
    timer = window.setTimeout(check, 2500);
  }
  cep.addEventListener?.(SYNC, sync);
  sync();
  return () => {
    disposed = true;
    window.clearTimeout(timer);
    cep.removeEventListener?.(SYNC, sync);
  };
}
