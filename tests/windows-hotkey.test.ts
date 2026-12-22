import { EventEmitter } from 'node:events';
import * as fs from 'node:fs';
import { tmpdir } from 'node:os';
import * as path from 'node:path';
import { PassThrough } from 'node:stream';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createCepAdapter } from '../src/lib/host/cepAdapter';
import { RESET_PALETTE, connectLauncher, hotkeyArgs, LAUNCHER, launcherStatus, runLauncher } from '../src/lib/host/windowsHotkey';
import type { AdobeCEPNative } from '../src/lib/host/csinterface';
import { settingsStore, updateSettings } from '../src/lib/store/stores';

const cleanup: (() => void)[] = [];
afterEach(() => {
  while (cleanup.length) cleanup.pop()!();
  delete window.__adobe_cep__;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
  settingsStore.reset();
  launcherStatus.reset();
});

function runtime() {
  const dir = fs.mkdtempSync(path.join(tmpdir(), 'pqa-'));
  cleanup.push(() => fs.rmSync(dir, { recursive: true, force: true }));
  const events = new EventEmitter();
  const open = vi.fn();
  const spawn = vi.fn((_file: string, _args: string[], _options: unknown) =>
    Object.assign(new EventEmitter(), { stdin: new PassThrough(), stdout: new PassThrough(), kill: vi.fn() }));
  vi.stubGlobal('cep_node', { require: (id: string) => ({ fs, path, child_process: { spawn } })[id] });
  function extension(id: string): AdobeCEPNative {
    return {
      getExtensionId: () => id,
      getSystemPath: () => dir,
      requestOpenExtension: open,
      addEventListener: (type, listener) => events.on(type, listener),
      removeEventListener: (type, listener) => events.off(type, listener),
      dispatchEvent: (event) => events.emit(event.type, event),
      getHostEnvironment: () => '{}',
      evalScript: vi.fn(), closeExtension: vi.fn(), registerKeyEventsInterest: vi.fn(),
    };
  }
  const launcher = extension(LAUNCHER);
  const main = extension('com.prequickapply.panel.main');
  window.__adobe_cep__ = launcher;
  const start = () => {
    const stop = runLauncher(launcher);
    cleanup.push(stop);
    return stop;
  };
  const connect = () => {
    const close = connectLauncher(main);
    cleanup.push(close);
    return close;
  };
  return { start, connect, open, spawn, main, events, config: path.join(dir, 'PRE Quick Apply/hotkey.json') };
}

describe('Windows CEP background launcher', () => {
  it('encodes exactly the selected shortcut as a virtual key and modifier mask', () => {
    expect(hotkeyArgs('Shift+C')).toEqual(['67', '4']);
    expect(hotkeyArgs('Ctrl+Alt+Shift+Space')).toEqual(['32', '7']);
    expect(hotkeyArgs('Alt+0')).toEqual(['48', '1']);
    expect(hotkeyArgs('F12')).toEqual(['123', '0']);
    for (const invalid of ['A', 'F13', 'Ctrl+C', 'Shift+C && bad']) expect(() => hotkeyArgs(invalid)).toThrow();
  });

  it('opens the modeless window on a signal before first menu use and again after closing', () => {
    const { start, connect, spawn, open } = runtime();
    const stop = start();
    expect(spawn).toHaveBeenCalledWith(expect.stringContaining(`QuickApplyHotkey-${__PQA_VERSION__}.exe`),
      ['67', '4'], { windowsHide: true, shell: false, stdio: 'pipe' });
    const proc = spawn.mock.results[0].value;
    proc.stdout.write('ready\r\n');
    expect(open).not.toHaveBeenCalled();
    proc.stdout.write('op');
    proc.stdout.write('en\r\n');
    expect(open).toHaveBeenCalledWith('com.prequickapply.panel.main', '');
    const close = connect();
    expect(launcherStatus.get()).toBe('ready');
    expect(spawn).toHaveBeenCalledTimes(1);
    close();
    expect(proc.kill).not.toHaveBeenCalled();
    proc.stdout.write('open\n');
    expect(open).toHaveBeenCalledTimes(2);
    stop();
    expect(proc.kill).toHaveBeenCalledTimes(1);
    proc.stdout.write('open\n');
    expect(open).toHaveBeenCalledTimes(2);
  });

  it('ignores startup warm signals, opens on demand and reuses the hidden renderer', () => {
    vi.useFakeTimers();
    const { start, connect, main, events, spawn, open } = runtime();
    start();
    const proc = spawn.mock.results[0].value;
    proc.stdout.write('ready\nwarm\nwarm\n');
    expect(proc.stdin.read()).toBeNull();
    expect(open).not.toHaveBeenCalled();
    proc.stdout.write('open\n');
    expect(open).toHaveBeenCalledTimes(1);
    window.__adobe_cep__ = main;
    connect();
    const adapter = createCepAdapter();
    const focus = vi.spyOn(window, 'focus').mockImplementation(() => {});
    const reset = vi.fn();
    window.addEventListener(RESET_PALETTE, reset);
    cleanup.push(() => window.removeEventListener(RESET_PALETTE, reset));
    events.emit('com.prequickapply.hotkey.hide', { extensionId: 'another.panel' });
    expect(proc.stdin.read()).toBeNull();
    adapter.close!();
    adapter.close!();
    expect(proc.stdin.read().toString()).toBe('hide\n');
    proc.stdout.write('hidden\n');
    expect(focus).not.toHaveBeenCalled();
    proc.stdout.write('shown\n');
    expect(focus).toHaveBeenCalledOnce();
    vi.advanceTimersByTime(1000);
    expect(main.closeExtension).not.toHaveBeenCalled();
    expect(reset).toHaveBeenCalledTimes(2);
    expect(open).toHaveBeenCalledTimes(1);
    proc.stdout.write('open\n');
    expect(open).toHaveBeenCalledTimes(2);
  });

  it('logs the native decision without treating a denied focus request as an open', async () => {
    const { start, spawn, open, config } = runtime();
    start();
    const proc = spawn.mock.results[0].value;
    const log = path.join(path.dirname(config), 'hotkey.log');
    proc.stdout.write('ready\nshown\nhotkey sho');
    proc.stdout.write('wn 7ms focus-pending\r\n');
    await vi.waitFor(() => expect(fs.readFileSync(log, 'utf8')).toContain('hotkey shown 7ms focus-pending'));
    expect(open).not.toHaveBeenCalled();
    proc.stdout.write('open\nhotkey open 3ms no-frame\n');
    await vi.waitFor(() => expect(fs.readFileSync(log, 'utf8')).toContain('hotkey open 3ms no-frame'));
    expect(open).toHaveBeenCalledOnce();
  });

  it('retries a missed hide once, then closes the extension if the frame still cannot be hidden', () => {
    vi.useFakeTimers();
    const { start, connect, main, spawn } = runtime();
    start();
    const proc = spawn.mock.results[0].value;
    proc.stdout.write('ready\n');
    window.__adobe_cep__ = main;
    const dispose = connect();
    const adapter = createCepAdapter();
    proc.stdout.write('shown\n');
    adapter.close!();
    proc.stdout.write('miss\n');
    expect(proc.stdin.read().toString()).toBe('hide\n');
    vi.advanceTimersByTime(120);
    expect(proc.stdin.read().toString()).toBe('hide\n');
    proc.stdout.write('miss\n');
    expect(main.closeExtension).toHaveBeenCalledOnce();
    dispose();
  });

  it('keeps the renderer when the retried hide succeeds after a miss', () => {
    vi.useFakeTimers();
    const { start, connect, main, spawn } = runtime();
    start();
    const proc = spawn.mock.results[0].value;
    proc.stdout.write('ready\n');
    window.__adobe_cep__ = main;
    const dispose = connect();
    const adapter = createCepAdapter();
    adapter.close!();
    proc.stdout.write('miss\n');
    vi.advanceTimersByTime(120);
    proc.stdout.write('hidden\n');
    expect(main.closeExtension).not.toHaveBeenCalled();
    adapter.close!();
    expect(proc.stdin.read().toString()).toBe('hide\nhide\nhide\n');
    proc.stdout.write('hidden\n');
    vi.advanceTimersByTime(2000);
    expect(main.closeExtension).not.toHaveBeenCalled();
    dispose();
  });

  it('keeps the renderer after one lost hide reply and closes after a second', () => {
    vi.useFakeTimers();
    const { start, connect, main, spawn } = runtime();
    start();
    const proc = spawn.mock.results[0].value;
    proc.stdout.write('ready\n');
    window.__adobe_cep__ = main;
    const dispose = connect();
    const adapter = createCepAdapter();
    adapter.close!();
    vi.advanceTimersByTime(750);
    expect(main.closeExtension).not.toHaveBeenCalled();
    adapter.close!();
    vi.advanceTimersByTime(750);
    expect(main.closeExtension).toHaveBeenCalledOnce();
    dispose();
  });

  it('sends hide during startup and repeats it when the launcher becomes ready', () => {
    vi.useFakeTimers();
    const { start, connect, main, events, spawn } = runtime();
    const hide = vi.fn();
    events.on('com.prequickapply.hotkey.hide', hide);
    window.__adobe_cep__ = main;
    connect();
    expect(launcherStatus.get()).toBe('starting');
    const adapter = createCepAdapter();
    adapter.close!();
    expect(hide).toHaveBeenCalledOnce();
    start();
    const proc = spawn.mock.results[0].value;
    proc.stdout.write('ready\n');
    expect(proc.stdin.read().toString()).toBe('hide\n');
    proc.stdout.write('hidden\n');
    expect(main.closeExtension).not.toHaveBeenCalled();
  });

  it('closes the extension on Esc when the launcher handshake timed out', () => {
    vi.useFakeTimers();
    const { connect, main, events } = runtime();
    const hide = vi.fn();
    events.on('com.prequickapply.hotkey.hide', hide);
    window.__adobe_cep__ = main;
    connect();
    vi.advanceTimersByTime(4100);
    expect(launcherStatus.get()).toBe('timeout');
    createCepAdapter().close!();
    expect(hide).toHaveBeenCalledOnce();
    expect(main.closeExtension).toHaveBeenCalledOnce();
  });

  it('closes the extension when a hide requested during startup never reaches a launcher', () => {
    vi.useFakeTimers();
    const { connect, main, events } = runtime();
    const hide = vi.fn();
    events.on('com.prequickapply.hotkey.hide', hide);
    window.__adobe_cep__ = main;
    connect();
    createCepAdapter().close!();
    expect(hide).toHaveBeenCalledOnce();
    vi.advanceTimersByTime(4100);
    expect(launcherStatus.get()).toBe('timeout');
    expect(main.closeExtension).toHaveBeenCalledOnce();
  });

  it('re-arms the timeout for a late starting status after a timeout', () => {
    vi.useFakeTimers();
    const { connect, main, events } = runtime();
    window.__adobe_cep__ = main;
    connect();
    vi.advanceTimersByTime(4100);
    expect(launcherStatus.get()).toBe('timeout');
    events.emit('com.prequickapply.hotkey.status', { extensionId: LAUNCHER, data: 'starting' });
    expect(launcherStatus.get()).toBe('starting');
    createCepAdapter().close!();
    vi.advanceTimersByTime(4100);
    expect(launcherStatus.get()).toBe('timeout');
    expect(main.closeExtension).toHaveBeenCalledOnce();
  });

  it('sends hide from Windows panel.main before its launcher connection exists', () => {
    const { main, events } = runtime();
    window.__adobe_cep__ = main;
    vi.spyOn(navigator, 'platform', 'get').mockReturnValue('Win32');
    const hide = vi.fn();
    events.on('com.prequickapply.hotkey.hide', hide);
    createCepAdapter().close!();
    expect(hide).toHaveBeenCalledOnce();
    expect(main.closeExtension).not.toHaveBeenCalled();
  });

  it.each(['unavailable', 'failed', 'disabled'] as const)('tries HIDE before closing when %s', (state) => {
    const { connect, main, events } = runtime();
    window.__adobe_cep__ = main;
    connect();
    const calls: string[] = [];
    events.on('com.prequickapply.hotkey.hide', () => calls.push('hide'));
    main.closeExtension = () => calls.push('close');
    events.emit('com.prequickapply.hotkey.status', { extensionId: LAUNCHER, data: state });
    createCepAdapter().close!();
    expect(calls).toEqual(['hide', 'close']);
  });

  it('waits for an actual launcher failure before closing a pending dismissal', () => {
    const { start, connect, main, events, spawn } = runtime();
    start();
    window.__adobe_cep__ = main;
    connect();
    createCepAdapter().close!();
    events.emit('com.prequickapply.hotkey.status', { extensionId: 'another.panel', data: 'failed' });
    expect(main.closeExtension).not.toHaveBeenCalled();
    spawn.mock.results[0].value.emit('error', new Error('ENOENT'));
    expect(main.closeExtension).toHaveBeenCalledOnce();
  });

  it('persists rebind and disable across isolated storage, ignores stale processes and unrelated settings', () => {
    const { start, connect, spawn, open, config } = runtime();
    const stop = start();
    const close = connect();
    const first = spawn.mock.results[0].value;
    updateSettings({ reduceMotion: true });
    expect(spawn).toHaveBeenCalledTimes(1);
    updateSettings({ shortcuts: { ...settingsStore.get().shortcuts, 'palette.open': 'F8' } });
    expect(first.kill).toHaveBeenCalledOnce();
    expect(spawn.mock.calls[1][1]).toEqual(['119', '0']);
    first.stdout.write('ready\nopen\n');
    expect(open).not.toHaveBeenCalled();
    expect(JSON.parse(fs.readFileSync(config, 'utf8'))).toBe('F8');
    close();
    stop();
    settingsStore.reset();
    start();
    expect(spawn.mock.calls[2][1]).toEqual(['119', '0']);
    updateSettings({ windowsHotkey: false });
    connect();
    expect(launcherStatus.get()).toBe('disabled');
    expect(spawn.mock.results[2].value.kill).toHaveBeenCalledOnce();
    expect(JSON.parse(fs.readFileSync(config, 'utf8'))).toBeNull();
    expect(JSON.parse(localStorage.getItem('pqa:settings')!).windowsHotkey).toBe(false);
    settingsStore.reset();
    expect(spawn.mock.calls[3][1]).toEqual(['67', '4']);
  });

  it('diagnoses unavailable CEP startup, invalid files and blocked executables', () => {
    vi.useFakeTimers();
    const { start, connect, spawn, config, open } = runtime();
    connect();
    vi.advanceTimersByTime(4100);
    expect(open).toHaveBeenCalledWith(LAUNCHER, '');
    expect(launcherStatus.get()).toBe('timeout');
    fs.writeFileSync(config, '"bad command"');
    start();
    expect(launcherStatus.get()).toBe('unavailable');
    expect(spawn).not.toHaveBeenCalled();
    updateSettings({ shortcuts: { ...settingsStore.get().shortcuts, 'palette.open': 'F7' } });
    spawn.mock.results[0].value.emit('error', new Error('ENOENT'));
    expect(launcherStatus.get()).toBe('failed');
  });
});
