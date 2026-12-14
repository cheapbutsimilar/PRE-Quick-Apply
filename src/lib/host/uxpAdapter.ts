/**
 * Experimental UXP adapter (Premiere Pro 25.x+ with the `premierepro` UXP module).
 *
 * UXP has a transactional, async DOM. This adapter covers Quick Apply (video
 * effects + transitions by matchName), context, and the blend-mode part of the
 * Difference Checker (Difference / Normal / Restore on the selected clip above
 * V1). Clip re-alignment, the inspection layer and split/wipe currently need
 * the CEP build — the adapter reports UNSUPPORTED_IN_UXP for those.
 */
import { HostError, type ApplyPayload, type HostAdapter, type HostCommand, type HostContext } from './types';

/* eslint-disable @typescript-eslint/no-explicit-any */
type Ppro = any;

const UXP_BLEND = { normal: 0, difference: 23 };

export function getUxpModule(): Ppro | null {
  try {
    const req = (globalThis as { require?: (id: string) => unknown }).require;
    if (typeof req !== 'function') return null;
    return req('premierepro') as Ppro;
  } catch {
    return null;
  }
}

async function project(ppro: Ppro) {
  const p = await ppro.Project.getActiveProject();
  if (!p) throw new HostError('NO_PROJECT', 'No open project.');
  return p;
}

async function sequence(ppro: Ppro) {
  const p = await project(ppro);
  const s = await p.getActiveSequence();
  if (!s) throw new HostError('NO_SEQUENCE', 'No active sequence — open a sequence in the Timeline.');
  return { project: p, sequence: s };
}

async function selectedTrackItems(seq: any): Promise<any[]> {
  const selection = await seq.getSelection();
  const items = selection ? await selection.getTrackItems() : [];
  return items ?? [];
}

function transact(proj: any, label: string, build: (compound: any) => void) {
  const run = () => proj.executeTransaction((compound: any) => build(compound), label);
  return typeof proj.lockedAccess === 'function' ? proj.lockedAccess(run) : run();
}

async function blendParam(item: any) {
  const chain = await item.getComponentChain();
  const count = await chain.getComponentCount();
  for (let i = 0; i < count; i++) {
    const comp = await chain.getComponentAtIndex(i);
    const match = await comp.getMatchName();
    if (match !== 'AE.ADBE Opacity') continue;
    const n = await comp.getParamCount();
    for (let j = 0; j < n; j++) {
      const param = await comp.getParam(j);
      if (/blend/i.test(param.displayName ?? '')) return param;
    }
    return comp.getParam(1);
  }
  throw new HostError('NO_OPACITY', 'Selected clip has no Opacity component.');
}

export function createUxpAdapter(ppro: Ppro): HostAdapter {
  const commands: Partial<Record<HostCommand, (payload: any) => Promise<unknown>>> = {
    async ping() {
      return { host: 'PPRO', version: '1.0.0', appVersion: 'UXP', qe: false };
    },
    async getContext(): Promise<HostContext> {
      const p = await ppro.Project.getActiveProject();
      const s = p ? await p.getActiveSequence() : null;
      const items = s ? await selectedTrackItems(s) : [];
      const selection = await Promise.all(
        items.map(async (it: any) => ({
          name: await it.getName(),
          type: (await it.getType?.()) === 2 ? ('audio' as const) : ('video' as const),
          track: (await it.getTrackIndex?.()) ?? 0,
          startSeconds: (await it.getStartTime()).seconds,
          endSeconds: (await it.getEndTime()).seconds,
        })),
      );
      return {
        appVersion: 'UXP',
        projectName: p ? p.name : '',
        sequence: s ? { id: s.guid?.toString?.() ?? s.name, name: s.name, videoTracks: await s.getVideoTrackCount(), audioTracks: await s.getAudioTrackCount(), fps: 0 } : null,
        selection,
        playheadSeconds: s ? (await s.getPlayerPosition()).seconds : 0,
        diff: null,
      };
    },
    async listInstalled() {
      const vf = (await ppro.VideoFilterFactory?.getMatchNames?.()) ?? [];
      const vt = (await ppro.TransitionFactory?.getVideoTransitionMatchNames?.()) ?? [];
      return { videoEffects: [], audioEffects: [], videoTransitions: [], audioTransitions: [], videoEffectMatchNames: vf, videoTransitionMatchNames: vt };
    },
    async apply(p: ApplyPayload) {
      const { project: proj, sequence: seq } = await sequence(ppro);
      const items = await selectedTrackItems(seq);
      if (items.length === 0) throw new HostError('NO_TARGET', 'Select one or more clips in the Timeline.');
      if (!p.matchName) throw new HostError('NO_MATCHNAME', 'UXP applies effects by matchName — this item has none.');
      if (p.kind === 'video-effect') {
        const chains = await Promise.all(items.map((it: any) => it.getComponentChain()));
        const comps = await Promise.all(items.map(() => ppro.VideoFilterFactory.createComponent(p.matchName)));
        transact(proj, `Apply ${p.name}`, (compound) => {
          chains.forEach((chain: any, i: number) => compound.addAction(chain.createAppendComponentAction(comps[i])));
        });
      } else if (p.kind === 'video-transition') {
        const transition = await ppro.TransitionFactory.createVideoTransition(p.matchName);
        transact(proj, `Apply ${p.name}`, (compound) => {
          for (const it of items) {
            const opts = new ppro.AddTransitionOptions();
            opts.setApplyToStart?.(p.placement === 'start');
            compound.addAction(it.createAddVideoTransitionAction(transition, opts));
          }
        });
      } else {
        throw new HostError('UNSUPPORTED_IN_UXP', 'Audio effects/transitions are not exposed by the UXP API yet — use the CEP panel.');
      }
      return { name: p.name, kind: p.kind, applied: items.length, failed: [], targets: await Promise.all(items.map((i: any) => i.getName())) };
    },
    async diffBlend(p: { mode: 'difference' | 'normal' | 'toggle'; blendValue?: number; normalValue?: number }) {
      const { project: proj, sequence: seq } = await sequence(ppro);
      const items = await selectedTrackItems(seq);
      if (items.length === 0) throw new HostError('NO_TARGET', 'Select the VFX clip (V2).');
      const value = p.mode === 'normal' ? (p.normalValue ?? UXP_BLEND.normal) : (p.blendValue ?? UXP_BLEND.difference);
      const params = await Promise.all(items.map(blendParam));
      transact(proj, 'Set blend mode', (compound) => {
        for (const param of params) compound.addAction(param.createSetValueAction(param.createKeyframe(value), true));
      });
      return null;
    },
  };
  commands.diffRun = (p: { blendValue?: number }) => commands.diffBlend!({ mode: 'difference', blendValue: p.blendValue });
  commands.diffRestore = (p: { normalValue?: number }) => commands.diffBlend!({ mode: 'normal', normalValue: p.normalValue });

  return {
    kind: 'uxp',
    label: 'Premiere (UXP)',
    isPalette: false,
    async call<T>(command: HostCommand, payload: unknown = {}): Promise<T> {
      const fn = commands[command];
      if (!fn) throw new HostError('UNSUPPORTED_IN_UXP', `"${command}" is available in the CEP panel only (for now).`);
      try {
        return (await fn(payload)) as T;
      } catch (e) {
        if (e instanceof HostError) throw e;
        throw new HostError('HOST_ERROR', e instanceof Error ? e.message : String(e));
      }
    },
  };
}
