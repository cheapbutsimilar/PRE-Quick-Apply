import type { ChildProcessWithoutNullStreams } from 'node:child_process';
import { shortcutError } from '../shortcuts';
import { createStore } from '../store/createStore';
import { settingsStore } from '../store/stores';
import { getNodeRequire } from '../update/nodeInstaller';
import { windowsKeyCode } from './cepKeys';
import { CSInterface, SystemPath, type AdobeCEPNative } from './csinterface';

export const LAUNCHER = 'com.prequickapply.panel.launcher';
const WINDOW = 'com.prequickapply.panel.main';
const SYNC = 'com.prequickapply.hotkey.sync';
const STATUS = 'com.prequickapply.hotkey.status';

const HIDE = 'com.prequickapply.hotkey.hide';
const WINDOW_STATE = 'com.prequickapply.hotkey.window';
export const RESET_PALETTE = 'pqa:reset-palette';

export type LauncherStatus = 'starting' | 'ready' | 'disabled' | 'unavailable' | 'failed' | 'timeout';
export const launcherStatus = createStore<LauncherStatus>('starting');

export function isWindowsCEP() {
  return !!window.__adobe_cep__ && /^Win/i.test(navigator.platform);
}

export function hotkeyArgs(chord: string): string[] {
  if (shortcutError(chord)) throw new Error('Invalid Quick Apply shortcut');
  const keys = chord.split('+');
  const code = windowsKeyCode(keys.pop()!);
  const modifiers = (keys.includes('Alt') ? 1 : 0) | (keys.includes('Ctrl') ? 2 : 0) | (keys.includes('Shift') ? 4 : 0);
  return [String(code), String(modifiers)];
}

function send(cep: AdobeCEPNative, type: string, data = '') {
  cep.dispatchEvent?.({ type, scope: 'APPLICATION', appId: 'PPRO', extensionId: cep.getExtensionId(), data });
}

function configuredKey() {
  const settings = settingsStore.get();
  return settings.windowsHotkey ? settings.shortcuts['palette.open'] : null;
}

// CEP can give the two extension IDs separate localStorage contexts. Mirror only
// this one preference. A sync event wakes the launcher on hosts that missed StartOn.
function services(cs: CSInterface) {
  const req = getNodeRequire();
  if (!req) throw new Error('CEP Node unavailable');
  const fs: typeof import('node:fs') = req('fs');
  const path: typeof import('node:path') = req('path');
  const dir = path.join(cs.getSystemPath(SystemPath.USER_DATA), 'PRE Quick Apply');
  const file = path.join(dir, 'hotkey.json');
  const exe = path.join(cs.getSystemPath(SystemPath.EXTENSION), `QuickApplyHotkey-${__PQA_VERSION__}.exe`);
  return {
    read(): string | null {
      if (!fs.existsSync(file)) return configuredKey();
      const value: unknown = JSON.parse(fs.readFileSync(file, 'utf8'));
      if (value === null || (typeof value === 'string' && !shortcutError(value))) return value;
      throw new Error('Invalid hotkey preference');
    },
    write(value: string | null) {
      const json = JSON.stringify(value);
      if (fs.existsSync(file) && fs.readFileSync(file, 'utf8') === json) return;
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(file + '.tmp', json);
      fs.renameSync(file + '.tmp', file);
    },
    async trace(line: string) {
      // Only native branch, time and result codes. Never log keys or window text.
      try {
        const log = path.join(dir, 'hotkey.log');
        const entry = `${new Date().toISOString()} ${line}\n`;
        await fs.promises.mkdir(dir, { recursive: true });
        const size = await fs.promises.stat(log).then((stat) => stat.size, () => 0);
        await fs.promises.writeFile(log, entry, { flag: size >= 64 * 1024 ? 'w' : 'a' });
      } catch { /* Diagnostics must not affect activation. */ }
    },
    start(key: string): ChildProcessWithoutNullStreams {
      return req('child_process').spawn(exe, hotkeyArgs(key), { windowsHide: true, shell: false, stdio: 'pipe' });
    },
  };
}

// Only the invisible extension owns a child. Native window operations never
// accept a handle, title or executable from an application event.
export function runLauncher(cep: AdobeCEPNative) {
  const cs = new CSInterface();
  let child: ChildProcessWithoutNullStreams | undefined;
  let current: string | null | undefined;
  let status: LauncherStatus = 'starting';
  function hide(event: unknown) {
    if ((event as { extensionId?: string }).extensionId !== WINDOW) return;
    if (status !== 'ready') return report(status);
    if (!child?.stdin.writable) {
      stop();
      return report('failed');
    }
    try {
      child.stdin.write('hide\n');
    } catch {
      stop();
      report('failed');
    }
  }
  function report(next: LauncherStatus) {
    status = next;
    send(cep, STATUS, status);
  }
  function stop() {
    const old = child;
    child = undefined;
    old?.kill();
  }
  function sync() {
    try {
      const api = services(cs);
      const key = api.read();
      if (key === current && child) return report(status);
      stop();
      current = key;
      if (key === null) return report('disabled');
      const proc = child = api.start(key);
      const failed = () => {
        if (child !== proc) return;
        stop();
        report('failed');
      };
      proc.once('error', failed);
      proc.stdin.once('error', failed);
      proc.once('close', failed);
      let pending = '';
      proc.stdout.setEncoding('utf8');
      proc.stdout.on('data', (chunk: string) => {
        if (child !== proc) return;
        const lines = (pending + chunk).split(/\r?\n/);
        pending = lines.pop()!;
        for (const line of lines) {
          if (line === 'ready') report('ready');
          if (status !== 'ready') continue;
          if (line.startsWith('hotkey ')) {
            void api.trace(line);
          } else if (line === 'open') {
            try { cs.requestOpenExtension(WINDOW); }
            catch { failed(); }
          } else if (line === 'shown' || line === 'hidden' || line === 'miss') {
            send(cep, WINDOW_STATE, line);
          }
        }
      });
      report('starting');
    } catch {
      stop();
      report('unavailable');
    }
  }

  cep.addEventListener?.(HIDE, hide);
  cep.addEventListener?.(SYNC, sync);
  sync();
  return () => {
    cep.removeEventListener?.(HIDE, hide);
    cep.removeEventListener?.(SYNC, sync);
    stop();
  };
}

let dismiss: (() => void) | undefined;

function sendHide(cep: AdobeCEPNative) {
  try { send(cep, HIDE); }
  catch { /* A transient event failure does not confirm launcher failure. */ }
}

// Short waits: one hide reply from the helper, and the pause before re-asking
// after a miss. Kept small so Esc never feels ignored.
const HIDE_REPLY_MS = 750;
const HIDE_RETRY_MS = 120;

function cannotHide() {
  // A launcher that never answered the startup handshake (timeout) cannot be
  // trusted to hide the frame either, so Esc has to fall back to closing.
  return ['unavailable', 'failed', 'disabled', 'timeout'].includes(launcherStatus.get());
}

export function closePalette(cs: CSInterface) {
  if (dismiss) return dismiss();
  // Non-Windows CEP has no native launcher.
  if (!isWindowsCEP() || cs.getExtensionID() !== WINDOW) return cs.closeExtension();
  sendHide(window.__adobe_cep__!);
  if (cannotHide()) cs.closeExtension();
}

export function connectLauncher(cep: AdobeCEPNative) {
  const cs = new CSInterface();
  let key: string | null | undefined;
  let timer: number | undefined;
  let wake: number | undefined;
  let pendingHide = false;
  let hideTimer: number | undefined;
  let misses = 0;
  let lostReplies = 0;
  function clearTimers() {
    window.clearTimeout(timer);
    window.clearTimeout(wake);
  }
  function setStatus(state: LauncherStatus) {
    const previous = launcherStatus.get();
    launcherStatus.set(state);
    if (!pendingHide) return;
    if (state === 'ready' && previous !== 'ready') requestHide();
    else if (cannotHide()) closeUnavailable();
    else if (state === 'starting') window.clearTimeout(hideTimer);
  }
  const onStatus = (event: unknown) => {
    const { extensionId, data: state } = event as { extensionId?: string; data?: LauncherStatus };
    if (extensionId !== LAUNCHER || !state) return;
    if (state === 'starting') {
      window.clearTimeout(wake);
      if (launcherStatus.get() !== 'starting') {
        // A late 'starting' after the startup timeout must still come back to
        // 'timeout', or a pending Esc would wait on it forever.
        window.clearTimeout(timer);
        timer = window.setTimeout(() => setStatus('timeout'), 4000);
      }
      setStatus(state);
      return;
    }
    if (!['ready', 'failed', 'disabled', 'unavailable'].includes(state)) return;
    clearTimers();
    setStatus(state);
  };
  function sync() {
    const next = configuredKey();
    if (next === key) return;
    try {
      services(cs).write(next);
      key = next;
      clearTimers();
      setStatus('starting');
      // Some hosts skip startup events after a live install. Explicitly wake
      // the invisible extension if opening the menu got no reply.
      wake = window.setTimeout(() => {
        try { cs.requestOpenExtension(LAUNCHER); }
        catch { clearTimers(); setStatus('unavailable'); }
      }, 600);
      timer = window.setTimeout(() => setStatus('timeout'), 4000);
      send(cep, SYNC);
    } catch {
      clearTimers();
      setStatus('unavailable');
    }
  }
  // A missing frame or late reply is not evidence that the launcher is gone.
  // Keep a close requested during startup until the helper can accept it.
  function clearHide() {
    pendingHide = false;
    window.clearTimeout(hideTimer);
  }
  function settleHide() {
    misses = 0;
    lostReplies = 0;
    clearHide();
  }
  function closeUnavailable() {
    clearHide();
    cs.closeExtension();
  }
  function requestHide() {
    pendingHide = true;
    window.clearTimeout(hideTimer);
    sendHide(cep);
    if (!pendingHide) return;
    if (cannotHide()) return closeUnavailable();
    if (launcherStatus.get() === 'ready') {
      // Allow a new Esc after one lost reply, without destroying the renderer.
      // A second lost reply means the hide path is not working at all, so
      // close the extension instead of leaving the palette open.
      hideTimer = window.setTimeout(() => {
        if (!pendingHide) return;
        if (++lostReplies >= 2) closeUnavailable();
        else clearHide();
      }, HIDE_REPLY_MS);
    }
    // While the launcher is still starting, the status handshake resolves the
    // request: 'ready' repeats it, and 'timeout' closes through cannotHide().
  }
  dismiss = () => {
    if (!pendingHide) requestHide();
  };
  const onWindowState = (event: unknown) => {
    const { extensionId, data } = event as { extensionId?: string; data?: string };
    if (extensionId !== LAUNCHER) return;
    if (data === 'miss') {
      // The launcher is alive but the native frame could not be hidden (not
      // found, ambiguous or still visible). Ask once more, then stop relying
      // on the helper and close the extension so Esc always dismisses.
      lostReplies = 0;
      if (++misses >= 2) return closeUnavailable();
      window.clearTimeout(hideTimer);
      hideTimer = window.setTimeout(() => { if (pendingHide) requestHide(); }, HIDE_RETRY_MS);
      return;
    }
    if (data !== 'hidden' && data !== 'shown') return;
    settleHide();
    if (data === 'shown') {
      try { window.focus(); } catch { /* Still focus the search input below. */ }
    }
    window.dispatchEvent(new Event(RESET_PALETTE));
  };
  cep.addEventListener?.(WINDOW_STATE, onWindowState);
  cep.addEventListener?.(STATUS, onStatus);
  const unsubscribe = settingsStore.subscribe(sync);
  sync();
  return () => {
    clearTimers();
    dismiss = undefined;
    clearHide();
    cep.removeEventListener?.(WINDOW_STATE, onWindowState);
    unsubscribe();
    cep.removeEventListener?.(STATUS, onStatus);
  };
}
