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

// Only the invisible extension owns a child. The search window can be destroyed
// and reopened repeatedly without leaving a listener behind on each close.
export function runLauncher(cep: AdobeCEPNative) {
  const cs = new CSInterface();
  let child: ChildProcessWithoutNullStreams | undefined;
  let current: string | null | undefined;
  let status: LauncherStatus = 'starting';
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
      proc.once('close', failed);
      let pending = '';
      proc.stdout.setEncoding('utf8');
      proc.stdout.on('data', (chunk: string) => {
        if (child !== proc) return;
        const lines = (pending + chunk).split(/\r?\n/);
        pending = lines.pop()!;
        for (const line of lines) {
          if (line === 'ready') report('ready');
          if (line === 'open' && status === 'ready') {
            try { cs.requestOpenExtension(WINDOW); }
            catch { failed(); }
          }
        }
      });
      report('starting');
    } catch {
      stop();
      report('unavailable');
    }
  }

  cep.addEventListener?.(SYNC, sync);
  sync();
  return () => {
    cep.removeEventListener?.(SYNC, sync);
    stop();
  };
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
  cep.addEventListener?.(STATUS, onStatus);
  const unsubscribe = settingsStore.subscribe(sync);
  sync();
  return () => {
    clearTimers();
    unsubscribe();
    cep.removeEventListener?.(STATUS, onStatus);
  };
}
