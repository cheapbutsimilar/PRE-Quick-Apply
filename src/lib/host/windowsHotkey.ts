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
  let warmed = false;
  function hide(event: unknown) {
    if ((event as { extensionId?: string }).extensionId !== WINDOW) return;
    if (status === 'ready' && child?.stdin.writable) child.stdin.write('hide\n');
    else send(cep, WINDOW_STATE, 'miss');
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
          if (line === 'warm' && !warmed) {
            warmed = true;
            try {
              proc.stdin.write('warm\n');
              cs.requestOpenExtension(WINDOW);
            } catch { /* Explicit activation can still retry. */ }
          } else if (line === 'open') {
            warmed = true;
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

export function closePalette(cs: CSInterface) {
  if (dismiss && launcherStatus.get() === 'ready') dismiss();
  else cs.closeExtension();
}

export function connectLauncher(cep: AdobeCEPNative) {
  const cs = new CSInterface();
  let key: string | null | undefined;
  let timer: number | undefined;
  let wake: number | undefined;
  function clearTimers() {
    window.clearTimeout(timer);
    window.clearTimeout(wake);
  }
  const onStatus = (event: unknown) => {
    const state = (event as { data?: LauncherStatus }).data;
    if (state === 'starting') return window.clearTimeout(wake);
    if (!state || !['ready', 'failed', 'disabled', 'unavailable'].includes(state)) return;
    clearTimers();
    launcherStatus.set(state);
  };
  function sync() {
    const next = configuredKey();
    if (next === key) return;
    try {
      services(cs).write(next);
      key = next;
      clearTimers();
      launcherStatus.set('starting');
      // Some hosts skip startup events after a live install. Explicitly wake
      // the invisible extension if opening the menu got no reply.
      wake = window.setTimeout(() => {
        try { cs.requestOpenExtension(LAUNCHER); }
        catch { clearTimers(); launcherStatus.set('unavailable'); }
      }, 600);
      timer = window.setTimeout(() => launcherStatus.set('timeout'), 4000);
      send(cep, SYNC);
    } catch {
      clearTimers();
      launcherStatus.set('unavailable');
    }
  }
  // A lost pipe or unsupported frame must never strand an unclosable panel.
  let pendingHide: number | undefined;
  function finishHide(fallback: boolean) {
    if (pendingHide === undefined) return;
    window.clearTimeout(pendingHide);
    pendingHide = undefined;
    if (fallback) cs.closeExtension();
  }
  dismiss = () => {
    if (pendingHide !== undefined) return;
    pendingHide = window.setTimeout(() => finishHide(true), 750);
    try { send(cep, HIDE); }
    catch { finishHide(true); }
  };
  const onWindowState = (event: unknown) => {
    const { extensionId, data } = event as { extensionId?: string; data?: string };
    if (extensionId !== LAUNCHER) return;
    if (data === 'miss') return finishHide(true);
    if (data !== 'hidden' && data !== 'shown') return;
    finishHide(false);
    window.dispatchEvent(new Event(RESET_PALETTE));
  };
  cep.addEventListener?.(WINDOW_STATE, onWindowState);
  cep.addEventListener?.(STATUS, onStatus);
  const unsubscribe = settingsStore.subscribe(sync);
  sync();
  return () => {
    clearTimers();
    dismiss = undefined;
    finishHide(false);
    cep.removeEventListener?.(WINDOW_STATE, onWindowState);
    unsubscribe();
    cep.removeEventListener?.(STATUS, onStatus);
  };
}
