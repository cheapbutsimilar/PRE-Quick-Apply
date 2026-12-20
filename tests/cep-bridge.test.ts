import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { createCepAdapter, jsxString } from '../src/lib/host/cepAdapter';
import { cepKeys } from '../src/lib/host/cepKeys';
import { defaultShortcuts } from '../src/lib/shortcuts';
import { createDemoProject } from '../src/mock/demoProject';
import { loadHostScript } from '../src/mock/runHost';
import type { HostContext } from '../src/lib/host';

const SOURCE = readFileSync(resolve(import.meta.dirname, '../jsx/host.jsx'), 'utf8');

/** Fake CEP runtime: evalScript() runs the script text against host.jsx + simulated Premiere. */
function installFakeCep(extensionId = 'com.prequickapply.panel.main') {
  const demo = createDemoProject();
  const PQA = loadHostScript(SOURCE, demo.sim);
  const scripts: string[] = [];
  window.__adobe_cep__ = {
    evalScript(script, cb) {
      scripts.push(script);
      let result: string;
      try {
        // eslint-disable-next-line @typescript-eslint/no-implied-eval
        result = String(new Function('PQA', `return (${script});`)(PQA));
      } catch {
        result = 'EvalScript error.';
      }
      setTimeout(() => cb?.(result), 0);
    },
    getHostEnvironment: () => JSON.stringify({ appName: 'PPRO', appVersion: '25.1.0', appLocale: 'en_US', appUILocale: 'en_US' }),
    getExtensionId: () => extensionId,
    getSystemPath: () => 'file:///ext',
    requestOpenExtension: () => undefined,
    closeExtension: () => undefined,
    registerKeyEventsInterest: () => undefined,
  };
  return { demo, scripts };
}

afterEach(() => {
  delete window.__adobe_cep__;
});

describe('CEP bridge', () => {
  it('escapes payloads into valid ExtendScript string literals', () => {
    const tricky = 'He said "hi"\\ \n\u2028 — 한글';
    const lit = jsxString(tricky);
    expect(lit).not.toMatch(/[\u2028\u2029]/);
    // eslint-disable-next-line @typescript-eslint/no-implied-eval
    expect(new Function(`return ${lit};`)()).toBe(tricky);
  });

  it('round-trips commands through evalScript → PQA.dispatch', async () => {
    const { scripts } = installFakeCep();
    const host = createCepAdapter();
    expect(host.kind).toBe('cep');
    expect(host.label).toBe('Premiere 25.1.0');
    expect(host.isPalette).toBe(true);
    const ctx = await host.call<HostContext>('getContext');
    expect(ctx.sequence?.name).toBe('SQ010_edit_v12');
    expect(scripts[scripts.length - 1]).toMatch(/^PQA\.dispatch\("getContext", "\{\}"\)$/);
  });

  it('sizes and closes the native modeless window without requesting a second extension', () => {
    installFakeCep();
    const calls: unknown[] = [];
    window.__adobe_cep__!.resizeContent = (width, height) => calls.push([width, height]);
    window.__adobe_cep__!.closeExtension = () => calls.push('close');
    window.__adobe_cep__!.requestOpenExtension = () => calls.push('open');
    const host = createCepAdapter();
    host.resizeWindow!(true);
    host.resizeWindow!(false);
    host.close!();
    expect(calls).toEqual([[400, 194], [420, 500], 'close']);
  });

  it('surfaces host errors as HostError with code', async () => {
    installFakeCep();
    const host = createCepAdapter();
    await expect(host.call('diffBlend', { mode: 'toggle' })).rejects.toMatchObject({ name: 'HostError', code: 'NO_DIFF' });
  });

  it('applies a quick-apply payload with quotes in the name', async () => {
    const { demo } = installFakeCep();
    const host = createCepAdapter();
    await expect(host.call('apply', { kind: 'video-effect', name: 'Gaussian "Blur"' })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await host.call('apply', { kind: 'video-effect', name: 'Gaussian Blur' });
    expect(demo.sim.sequence!.vTracks[1].items[0].component('AE.ADBE Gaussian Blur 2')).toBeDefined();
  });

  it('registers navigation and current bindings on both platforms, including capture mode', () => {
    installFakeCep();
    const host = createCepAdapter();
    let keys: unknown[] = [];
    window.__adobe_cep__!.registerKeyEventsInterest = (data) => { keys = JSON.parse(data); };
    host.registerShortcuts!(defaultShortcuts);
    expect(keys).toContainEqual(expect.objectContaining({ keyCode: 67, shiftKey: true }));
    expect(keys).toContainEqual({ keyCode: 40 });
    host.registerShortcuts!({ ...defaultShortcuts, 'palette.open': 'Alt+Q' });
    expect(keys).toContainEqual(expect.objectContaining({ keyCode: 81, altKey: true }));
    expect(keys).not.toContainEqual(expect.objectContaining({ keyCode: 67, shiftKey: true }));
    const mac = cepKeys(defaultShortcuts, false, true);
    expect(mac).toContainEqual(expect.objectContaining({ keyCode: 8, shiftKey: true }));
    expect(mac).toContainEqual(expect.objectContaining({ keyCode: 40, metaKey: true }));
    expect(cepKeys(defaultShortcuts, true, true)).toContainEqual(expect.objectContaining({ keyCode: 0, altKey: true }));
  });
});
