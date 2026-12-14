import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { createCepAdapter, jsxString } from '../src/lib/host/cepAdapter';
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
    expect(host.isPalette).toBe(false);
    const ctx = await host.call<HostContext>('getContext');
    expect(ctx.sequence?.name).toBe('SQ010_edit_v12');
    expect(scripts[scripts.length - 1]).toMatch(/^PQA\.dispatch\("getContext", "\{\}"\)$/);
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

  it('detects the floating palette extension', () => {
    installFakeCep('com.prequickapply.panel.palette');
    expect(createCepAdapter().isPalette).toBe(true);
  });
});
