import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import * as acorn from 'acorn';
import { beforeEach, describe, expect, it } from 'vitest';
import { createDemoProject, type DemoProject } from '../src/mock/demoProject';
import { TPS } from '../src/mock/premiereDom';
import { loadHostScript, type HostModule } from '../src/mock/runHost';

const SOURCE = readFileSync(resolve(import.meta.dirname, '../jsx/host.jsx'), 'utf8');

const DIFFERENCE = 23;

interface Envelope<T = any> {
  ok: boolean;
  data: T;
  error?: string;
  code?: string;
}

let demo: DemoProject;
let host: HostModule;

function call<T = any>(cmd: string, payload: unknown = {}): Envelope<T> {
  return JSON.parse(host.dispatch(cmd, JSON.stringify(payload))) as Envelope<T>;
}

const seq = () => demo.sim.sequence!;
const blendOf = (track: number, idx = 0) => seq().vTracks[track].items[idx].component('AE.ADBE Opacity')!.param('Blend Mode');

beforeEach(() => {
  demo = createDemoProject();
  host = loadHostScript(SOURCE, demo.sim);
});

describe('host.jsx — ExtendScript compatibility', () => {
  it('parses as ECMAScript 3', () => {
    expect(() => acorn.parse(SOURCE, { ecmaVersion: 3 })).not.toThrow();
  });

  it('is pure ASCII (ExtendScript file encoding safety)', () => {
    expect(/[^\x00-\x7f]/.test(SOURCE)).toBe(false);
  });

  it('avoids ES5+ built-ins missing from ExtendScript', () => {
    const code = SOURCE.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
    for (const banned of ['JSON.', '.forEach(', '.map(', '.filter(', 'Object.keys', 'Array.isArray', '.trim()', 'Date.now']) {
      expect(code.includes(banned), banned).toBe(false);
    }
  });

  it('returns a structured error for unknown commands', () => {
    const r = call('nope');
    expect(r.ok).toBe(false);
    expect(r.code).toBe('UNKNOWN_COMMAND');
  });

  it('own JSON stringify round-trips escapes', () => {
    const s = host.dispatch('ping', '');
    expect(JSON.parse(s).ok).toBe(true);
    const tricky = (host as unknown as { stringify: (v: unknown) => string }).stringify({ a: 'q"\\\n\u2028', b: [1, true, null], c: undefined });
    expect(JSON.parse(tricky)).toEqual({ a: 'q"\\\n\u2028', b: [1, true, null] });
  });
});

describe('context & library', () => {
  it('reports sequence and selection', () => {
    const r = call('getContext');
    expect(r.ok).toBe(true);
    expect(r.data.sequence.name).toBe('SQ010_edit_v12');
    expect(r.data.sequence.fps).toBe(24);
    expect(r.data.selection).toHaveLength(1);
    expect(r.data.selection[0]).toMatchObject({ name: 'SH010_comp_v002.mov', type: 'video', track: 1 });
  });

  it('lists installed effects through QE', () => {
    const r = call('listInstalled');
    expect(r.data.videoEffects).toContain('Gaussian Blur');
    expect(r.data.videoEffects).toContain('Halation Pro');
    expect(r.data.audioTransitions).toContain('Constant Power');
  });
});

describe('apply', () => {
  it('applies a video effect to the selected clip via QE', () => {
    const r = call('apply', { kind: 'video-effect', name: 'Gaussian Blur', matchName: 'AE.ADBE Gaussian Blur 2' });
    expect(r.ok).toBe(true);
    expect(r.data.applied).toBe(1);
    expect(seq().vTracks[1].items[0].component('AE.ADBE Gaussian Blur 2')).toBeDefined();
  });

  it('prefers the stable ID over an ambiguous English name, then retries display name for legacy QE', () => {
    const apply = (matchName: string) => call('apply', { kind: 'video-effect', name: 'Crop', matchName });
    expect(apply('AE.ADBE Gaussian Blur 2').ok).toBe(true);
    expect(seq().vTracks[1].items[0].component('AE.ADBE Gaussian Blur 2')).toBeDefined();
    expect(apply('Unknown ID').ok).toBe(true);
    expect(seq().vTracks[1].items[0].component('AE.ADBE Crop')).toBeDefined();
  });

  it('resolves by matchName when the display name is unknown (localized UI)', () => {
    const r = call('apply', { kind: 'video-effect', name: '가우시안 흐림', matchName: 'AE.ADBE Gaussian Blur 2' });
    expect(r.ok).toBe(true);
  });

  it('falls back to the clip under the playhead on the targeted track', () => {
    demo.sim.clearSelection();
    const r = call('apply', { kind: 'video-effect', name: 'Lumetri Color', matchName: 'AE.ADBE Lumetri' });
    expect(r.ok).toBe(true);
    expect(r.data.targets).toEqual(['SH010_plate.mov']);
  });

  it('errors with NO_TARGET when nothing is selected and fallback is off', () => {
    demo.sim.clearSelection();
    const r = call('apply', { kind: 'video-effect', name: 'Lumetri Color', fallbackPlayhead: false });
    expect(r.code).toBe('NO_TARGET');
  });

  it('applies audio effects to audio clips only', () => {
    seq().aTracks[0].items[0].setSelected(true);
    const r = call('apply', { kind: 'audio-effect', name: 'DeNoise', matchName: 'Audition.DeNoise' });
    expect(r.data.applied).toBe(1);
    expect(seq().aTracks[0].items[0].component('Audition.DeNoise')).toBeDefined();
  });

  it('adds transitions at the requested edge', () => {
    demo.sim.clearSelection();
    seq().vTracks[0].items[0].setSelected(true);
    const r = call('apply', { kind: 'video-transition', name: 'Cross Dissolve', placement: 'both', transitionFrames: 12 });
    expect(r.ok).toBe(true);
    const tr = seq().vTracks[0].transitionList;
    expect(tr).toHaveLength(2);
    expect(tr[0].durationTicks).toBeCloseTo(0.5 * TPS, -3);
  });

  it('reports NOT_FOUND for effects missing from this build', () => {
    const r = call('apply', { kind: 'video-effect', name: 'RGB Color Corrector', matchName: 'AE.ADBE RGB Color Corrector' });
    expect(r.code).toBe('NOT_FOUND');
  });
});

describe('preset slots', () => {
  it('captures an effect stack and re-applies it with parameters', () => {
    call('apply', { kind: 'video-effect', name: 'Gaussian Blur' });
    const blur = seq().vTracks[1].items[0].component('AE.ADBE Gaussian Blur 2')!;
    blur.properties[0].setValue(42);
    const cap = call('capturePreset');
    expect(cap.ok).toBe(true);
    expect(cap.data.effects).toHaveLength(1);
    expect(cap.data.effects[0].params[0]).toEqual({ name: 'Blurriness', value: 42 });

    demo.sim.clearSelection();
    seq().vTracks[0].items[1].setSelected(true);
    const r = call('applyPreset', { name: 'Soft', effects: cap.data.effects });
    expect(r.ok).toBe(true);
    expect(seq().vTracks[0].items[1].component('AE.ADBE Gaussian Blur 2')!.param('Blurriness')).toBe(42);
  });

  it('refuses to capture a clip without effects', () => {
    expect(call('capturePreset').code).toBe('NO_EFFECTS');
  });
});

describe('VFX difference checker', () => {
  it('aligns the selected VFX clip over the V1 original and sets Difference', () => {
    const r = call('diffRun', { blendValue: DIFFERENCE });
    expect(r.ok).toBe(true);
    const v2 = seq().vTracks[1].items;
    expect(v2).toHaveLength(1);
    expect(v2[0].name).toBe('SH010_comp_v002.mov');
    expect(v2[0].startTicks).toBe(0);
    expect(v2[0].endTicks).toBe(5 * TPS);
    expect(v2[0].inTicks).toBe(0.5 * TPS); // keeps the clip's source in-point
    expect(blendOf(1)).toBe(DIFFERENCE);
    expect(r.data.original.name).toBe('SH010_plate.mov');
    expect(r.data.alignedFrom).toMatchObject({ track: 1, startSeconds: 1.25 });
  });

  it('refuses to overwrite the previous shot while placing bin footage', () => {
    demo.sim.clearSelection();
    seq().vTracks[0].items[1].setSelected(true);
    expect(call('diffRun').code).toBe('TRACK_BUSY');
    expect(seq().vTracks[1].items[0].endTicks).toBe(6.25 * TPS);
  });

  it('moves the existing edit, preserves its effects and restores only the changed crop edge', () => {
    const clip = seq().vTracks[1].items[0];
    call('apply', { kind: 'video-effect', name: 'Crop' });
    const crop = clip.component('AE.ADBE Crop')!;
    crop.properties[0].setValue(8);
    crop.properties[2].setValue(12);
    expect(call('diffRun').ok).toBe(true);
    expect(seq().vTracks[1].items[0]).toBe(clip);
    expect(call('diffCompare', { mode: 'split' }).ok).toBe(true);
    expect(crop.param('Left')).toBe(8);
    expect(crop.param('Right')).toBe(50);
    call('diffCompare', { mode: 'wipe', position: 80 });
    call('diffRestore');
    expect(crop.param('Right')).toBe(12);
  });

  it('leaves animated Crop and editor keyframes alone', () => {
    call('apply', { kind: 'video-effect', name: 'Crop' });
    const right = seq().vTracks[1].items[0].component('AE.ADBE Crop')!.properties[2];
    right.setValue(7);
    right.isTimeVarying = () => true;
    call('diffRun');
    expect(call('diffCompare', { mode: 'split' }).code).toBe('KEYFRAMES');
    call('diffRestore');
    expect(right.getValue()).toBe(7);
  });

  it('toggles from live, localized V2 after Premiere Undo and never targets a replacement', () => {
    const clip = seq().vTracks[1].items[0];
    const param = clip.component('AE.ADBE Opacity')!.properties[1];
    param.displayName = '혼합 모드';
    call('diffRun', { blendValue: 18 });
    param.setValue(0);
    expect(call('diffState').data.blend).toBe('normal');
    expect(call('diffBlend', { mode: 'toggle', blendValue: 18 }).data.blend).toBe('difference');
    expect(param.getValue()).toBe(18);
    expect(blendOf(0)).toBe(0);
    clip.remove();
    seq().vTracks[1].place(demo.media.vfxA, 0, 5 * TPS).component('AE.ADBE Opacity')!.properties[1].setValue(4);
    expect(call('diffBlend', { mode: 'toggle' }).code).toBe('VFX_MISSING');
    call('diffRestore');
    expect(blendOf(1)).toBe(4);
  });

  it('is idempotent when already aligned', () => {
    call('diffRun', { blendValue: DIFFERENCE });
    const r = call('diffRun', { blendValue: DIFFERENCE });
    expect(r.ok).toBe(true);
    expect(r.data.alignedFrom).toBeNull();
    expect(seq().vTracks[1].items).toHaveLength(1);
  });

  it('places footage selected in the Project panel when only the V1 original is selected', () => {
    demo.sim.clearSelection();
    seq().vTracks[1].items[0].endTicks = 5 * TPS; // free V2 before placing the next delivery
    seq().vTracks[0].items[1].setSelected(true); // SH020 plate (nothing above it)
    const r = call('diffRun', { blendValue: DIFFERENCE });
    expect(r.ok).toBe(true);
    const placed = seq().vTracks[1].items.find((i) => i.name === 'SH020_comp_v001.mov')!;
    expect(placed.startTicks).toBe(5 * TPS);
    expect(placed.endTicks).toBe(9 * TPS); // trimmed to the original's length
    expect(demo.media.vfxB.inTicks).toBeNull(); // source in/out restored
  });

  it('creates V2 when the sequence has a single video track', () => {
    const s = demo.sim.createSequence('one_track', 25, 1, 1);
    s.vTracks[0].place(demo.media.plateA, 0, 4 * TPS).setSelected(true);
    demo.sim.projectSelection = [demo.media.vfxA];
    const r = call('diffRun', { blendValue: DIFFERENCE });
    expect(r.ok).toBe(true);
    expect(s.vTracks.length).toBe(2);
    expect(s.vTracks[1].items[0].name).toBe('SH010_comp_v002.mov');
  });

  it('toggles Difference ↔ Normal', () => {
    call('diffRun', { blendValue: DIFFERENCE });
    expect(call('diffBlend', { mode: 'toggle', blendValue: DIFFERENCE }).data.blend).toBe('normal');
    expect(blendOf(1)).toBe(0);
    expect(call('diffBlend', { mode: 'toggle', blendValue: DIFFERENCE }).data.blend).toBe('difference');
    expect(blendOf(1)).toBe(DIFFERENCE);
  });

  it('adds a high-contrast inspection adjustment layer on V3 and removes it', () => {
    call('diffRun', { blendValue: DIFFERENCE });
    const on = call('diffContrast', { enabled: true, level: 'high' });
    expect(on.ok).toBe(true);
    const v3 = seq().vTracks[2].items;
    expect(v3).toHaveLength(1);
    expect(v3[0].name).toBe('PQA Inspect');
    expect(v3[0].endTicks).toBe(5 * TPS);
    expect(v3[0].component('AE.ADBE Easy Levels2')!.param('(RGB) White Input Level')).toBe(16);
    // change level in place
    call('diffContrast', { enabled: true, level: 'low' });
    expect(seq().vTracks[2].items).toHaveLength(1);
    expect(seq().vTracks[2].items[0].component('AE.ADBE Easy Levels2')!.param('(RGB) White Input Level')).toBe(64);
    const off = call('diffContrast', { enabled: false });
    expect(off.data.contrast).toBeNull();
    expect(seq().vTracks[2].items).toHaveLength(0);
  });

  it('explains how to fix a missing adjustment layer', () => {
    const fresh = createDemoProject();
    fresh.sim.app.project.rootItem.removeChild(fresh.media.adjustment);
    const h = loadHostScript(SOURCE, fresh.sim);
    JSON.parse(h.dispatch('diffRun', JSON.stringify({ blendValue: DIFFERENCE })));
    const r = JSON.parse(h.dispatch('diffContrast', JSON.stringify({ enabled: true })));
    expect(r.code).toBe('NO_ADJUSTMENT');
  });

  it('builds split / wipe comparison with Crop on the VFX clip', () => {
    call('diffRun', { blendValue: DIFFERENCE });
    call('diffCompare', { mode: 'split' });
    const crop = () => seq().vTracks[1].items[0].component('AE.ADBE Crop')!;
    expect(crop().param('Right')).toBe(50);
    call('diffCompare', { mode: 'wipe', position: 30 });
    expect(crop().param('Right')).toBe(70);
    const off = call('diffCompare', { mode: 'off' });
    expect(off.data.compare).toBe('off');
    expect(crop().param('Right')).toBe(0);
  });

  it('restores Normal blend, clears crop and removes the inspection layer', () => {
    call('diffRun', { blendValue: DIFFERENCE });
    call('diffContrast', { enabled: true, level: 'medium' });
    call('diffCompare', { mode: 'split' });
    const r = call('diffRestore', { normalValue: 0, blendValue: DIFFERENCE });
    expect(r.ok).toBe(true);
    expect(r.data.removedInspection).toBe(true);
    expect(blendOf(1)).toBe(0);
    expect(seq().vTracks[1].items[0].component('AE.ADBE Crop')!.param('Right')).toBe(0);
    expect(seq().vTracks[2].items).toHaveLength(0);
    expect(call('diffState').data).toBeNull();
  });

  it('restores selected clips even without session state', () => {
    seq().vTracks[1].items[0].component('AE.ADBE Opacity')!.properties[1].setValue(DIFFERENCE);
    const r = call('diffRestore', { normalValue: 0 });
    expect(r.ok).toBe(true);
    expect(blendOf(1)).toBe(0);
  });

  it('B-1: Run -> High-contrast ON -> Re-run keeps the V2 VFX clip (nothing selected)', () => {
    call('diffRun', { blendValue: DIFFERENCE });
    call('diffContrast', { enabled: true, level: 'high' });
    demo.sim.clearSelection();
    const r = call('diffRun', { blendValue: DIFFERENCE });
    expect(r.ok).toBe(true);
    expect(r.data.vfx.name).toBe('SH010_comp_v002.mov');
    const v2 = seq().vTracks[1].items;
    expect(v2.map((i) => i.name)).toEqual(['SH010_comp_v002.mov']);
    expect(blendOf(1)).toBe(DIFFERENCE);
    // inspection layer untouched and still tracked, so Restore can clean it up
    expect(seq().vTracks[2].items.map((i) => i.name)).toEqual(['PQA Inspect']);
    expect(r.data.contrast).toMatchObject({ track: 2, level: 'high' });
    const restore = call('diffRestore', { normalValue: 0, blendValue: DIFFERENCE });
    expect(restore.data.removedInspection).toBe(true);
    expect(seq().vTracks[1].items[0].name).toBe('SH010_comp_v002.mov');
    expect(blendOf(1)).toBe(0);
    expect(seq().vTracks[2].items).toHaveLength(0);
  });

  it('B-1: Re-run with the V2 VFX clip (or the inspection layer) selected keeps the pair', () => {
    call('diffRun', { blendValue: DIFFERENCE });
    call('diffContrast', { enabled: true, level: 'medium' });
    for (const pick of [() => seq().vTracks[1].items[0], () => seq().vTracks[2].items[0]]) {
      demo.sim.clearSelection();
      pick().setSelected(true);
      const r = call('diffRun', { blendValue: DIFFERENCE });
      expect(r.ok).toBe(true);
      expect(r.data.vfx.name).toBe('SH010_comp_v002.mov');
      expect(seq().vTracks[1].items.map((i) => i.name)).toEqual(['SH010_comp_v002.mov']);
      expect(seq().vTracks[2].items.map((i) => i.name)).toEqual(['PQA Inspect']);
    }
  });

  it('B-1: a PQA Inspect / adjustment layer is never picked as the VFX clip', () => {
    // An inspection layer left over the original (e.g. from a previous Premiere session — no saved state).
    seq().vTracks[2].place(demo.media.adjustment, 0, 5 * TPS).name = 'PQA Inspect';
    demo.sim.global.PQA_DIFF = {};
    for (const select of [() => undefined, () => seq().vTracks[2].items[0].setSelected(true)]) {
      demo.sim.global.PQA_DIFF = {};
      demo.sim.clearSelection();
      select();
      const r = call('diffRun', { blendValue: DIFFERENCE });
      expect(r.ok).toBe(true);
      expect(r.data.vfx.name).toBe('SH010_comp_v002.mov');
      expect(r.data.vfx.track).toBe(1);
      expect(seq().vTracks[1].items.map((i) => i.name)).toEqual(['SH010_comp_v002.mov']);
      expect(seq().vTracks[2].items.map((i) => i.name)).toEqual(['PQA Inspect']);
    }
    // Selecting the original together with the inspection layer still pairs with the real VFX clip.
    demo.sim.global.PQA_DIFF = {};
    demo.sim.clearSelection();
    seq().vTracks[0].items[0].setSelected(true);
    seq().vTracks[2].items[0].setSelected(true);
    const r = call('diffRun', { blendValue: DIFFERENCE });
    expect(r.data.vfx.name).toBe('SH010_comp_v002.mov');
  });

  it('starting a check on a different pair restores the previous one first', () => {
    call('diffRun', { blendValue: DIFFERENCE });
    call('diffContrast', { enabled: true, level: 'medium' });
    demo.sim.clearSelection();
    seq().vTracks[0].items[1].setSelected(true); // SH020 plate → comp from the Project panel
    const r = call('diffRun', { blendValue: DIFFERENCE, normalValue: 0 });
    expect(r.data.vfx.name).toBe('SH020_comp_v001.mov');
    expect(blendOf(1, 0)).toBe(0); // SH010 comp back to Normal
    expect(seq().vTracks[2].items).toHaveLength(0); // old inspection layer removed
  });

  it('requires a check before toggles', () => {
    expect(call('diffBlend', { mode: 'toggle' }).code).toBe('NO_DIFF');
  });
});
