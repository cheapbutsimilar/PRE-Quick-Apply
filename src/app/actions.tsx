import { createContext, useCallback, useContext, useMemo, type ReactNode } from 'react';
import type { CatalogItem, CommandId } from '../lib/catalog';
import type {
  ApplyResult,
  CaptureResult,
  CompareMode,
  ContrastLevel,
  DiffSummary,
  InstalledLists,
  PresetApplyResult,
  RestoreResult,
} from '../lib/host';
import { useStore } from '../lib/store/createStore';
import {
  installedStore,
  presetsStore,
  recentsStore,
  recordUse,
  setSlot,
  settingsStore,
  toast,
} from '../lib/store/stores';
import { describeError, useHost } from './HostProvider';

export type Tab = 'search' | 'vfx' | 'presets' | 'settings';

interface Navigation {
  setTab: (tab: Tab) => void;
  openPalette: () => void;
}

const NavCtx = createContext<Navigation | null>(null);

export function NavigationProvider({ value, children }: { value: Navigation; children: ReactNode }) {
  return <NavCtx.Provider value={value}>{children}</NavCtx.Provider>;
}

function useNavigation(): Navigation {
  return useContext(NavCtx) ?? { setTab: () => undefined, openPalette: () => undefined };
}

const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;

/** Wrap an async action: success toast on resolve, friendly error toast on reject. */
async function guarded<T>(fn: () => Promise<T>, onOk?: (r: T) => void): Promise<T | undefined> {
  try {
    const r = await fn();
    onOk?.(r);
    return r;
  } catch (e) {
    const { title, detail } = describeError(e);
    toast('error', title, detail);
    return undefined;
  }
}

/* ------------------------------ VFX difference checker ------------------------------ */

export function useVfx() {
  const { call, context } = useHost();
  const settings = useStore(settingsStore);
  const diff: DiffSummary | null = context?.diff ?? null;
  const blendValues = { blendValue: settings.blendDifference, normalValue: settings.blendNormal };

  const run = useCallback(
    () =>
      guarded(
        () => call<DiffSummary>('diffRun', { blendValue: settings.blendDifference, normalValue: settings.blendNormal }, 'diffRun'),
        (d) =>
          toast(
            'success',
            'Difference check ready',
            `${d.vfx.name} over ${d.original.name}${d.alignedFrom ? ' — aligned to V' + (d.vfx.track + 1) : ''}`,
          ),
      ),
    [call, settings.blendDifference, settings.blendNormal],
  );

  const setBlend = useCallback(
    (mode: 'difference' | 'normal' | 'toggle') =>
      guarded(() => call<DiffSummary>('diffBlend', { mode, ...blendValues }, 'diffBlend'), (d) =>
        toast('info', d.blend === 'difference' ? 'Blend: Difference' : 'Blend: Normal'),
      ),
    [call, settings.blendDifference, settings.blendNormal],
  );

  const setContrast = useCallback(
    (enabled: boolean, level: ContrastLevel = settings.contrastLevel) =>
      guarded(
        () => call<DiffSummary>('diffContrast', { enabled, level, adjustmentName: settings.adjustmentName }, 'diffContrast'),
        (d) => toast('info', d.contrast ? `High-contrast inspection · ${d.contrast.level}` : 'Inspection layer removed'),
      ),
    [call, settings.contrastLevel, settings.adjustmentName],
  );

  const setCompare = useCallback(
    (mode: CompareMode, position?: number, quiet = false) =>
      guarded(
        () => call<DiffSummary>('diffCompare', { mode, position }, quiet ? 'diffCompareQuiet' : 'diffCompare'),
        (d) => !quiet && toast('info', d.compare === 'off' ? 'Comparison off' : `Comparison: ${d.compare}`),
      ),
    [call],
  );

  const restore = useCallback(
    () =>
      guarded(
        () => call<RestoreResult>('diffRestore', blendValues, 'diffRestore'),
        (r) => toast('success', 'Restored', `${r.restored.join(', ') || 'Clip'} back to Normal${r.removedInspection ? ' · inspection layer removed' : ''}`),
      ),
    [call, settings.blendDifference, settings.blendNormal],
  );

  return { diff, run, setBlend, setContrast, setCompare, restore };
}

/* ------------------------------ library / presets ------------------------------ */

export function useLibrary() {
  const { call } = useHost();

  const syncInstalled = useCallback(
    () =>
      guarded(
        () => call<InstalledLists>('listInstalled', {}, 'sync'),
        (lists) => {
          installedStore.set({ lists, syncedAt: Date.now() });
          const total = lists.videoEffects.length + lists.audioEffects.length + lists.videoTransitions.length + lists.audioTransitions.length;
          toast('success', 'Library synced', `${total} effects & transitions reported by Premiere`);
        },
      ),
    [call],
  );

  const capture = useCallback(
    async (slotIndex?: number) => {
      const slots = presetsStore.get();
      const index = slotIndex ?? slots.findIndex((s) => s.effects.length === 0);
      if (index < 0) {
        toast('error', 'All preset slots are full', 'Clear a slot first.');
        return;
      }
      return guarded(
        () => call<CaptureResult>('capturePreset', {}, 'capture'),
        (r) => {
          const name = r.effects.length === 1 ? r.effects[0].name : `${r.effects[0].name} +${r.effects.length - 1}`;
          setSlot(index, { name, effects: r.effects, capturedFrom: r.clipName, updatedAt: Date.now() });
          toast('success', `Captured to slot ${index + 1}`, `${plural(r.effects.length, 'effect')} from ${r.clipName}`);
        },
      );
    },
    [call],
  );

  const applySlot = useCallback(
    (index: number) => {
      const slot = presetsStore.get()[index];
      if (!slot || slot.effects.length === 0) {
        toast('info', `Slot ${index + 1} is empty`, 'Select a clip with effects and press Capture.');
        return Promise.resolve(undefined);
      }
      return guarded(
        () => call<PresetApplyResult>('applyPreset', { name: slot.name, effects: slot.effects, fallbackPlayhead: settingsStore.get().fallbackPlayhead }, 'preset'),
        (r) => {
          recordUse(`preset.${index}`);
          toast('success', slot.name, `${plural(r.applied, 'effect')} applied${r.missing.length ? ` · missing: ${r.missing.join(', ')}` : ''}`);
        },
      );
    },
    [call],
  );

  return { syncInstalled, capture, applySlot };
}

/* ------------------------------ executor ------------------------------ */

export interface ExecuteOptions {
  placement?: 'start' | 'end' | 'both';
}

/** Run any catalog item: effect / transition / preset / command. Resolves true on success. */
export function useExecutor() {
  const { call, host } = useHost();
  const nav = useNavigation();
  const vfx = useVfx();
  const lib = useLibrary();

  const runCommand = useCallback(
    async (id: CommandId): Promise<unknown> => {
      switch (id) {
        case 'diff.run':
          return vfx.run();
        case 'diff.toggleBlend':
          return vfx.setBlend('toggle');
        case 'diff.contrast':
          return vfx.setContrast(!vfx.diff?.contrast);
        case 'diff.split':
          return vfx.setCompare('split');
        case 'diff.wipe':
          return vfx.setCompare('wipe', vfx.diff?.comparePosition ?? 50);
        case 'diff.compareOff':
          return vfx.setCompare('off');
        case 'diff.restore':
          return vfx.restore();
        case 'sync.installed':
          return lib.syncInstalled();
        case 'preset.capture':
          return lib.capture();
        case 'palette.open':
          if (host.openPalette) host.openPalette();
          else nav.openPalette();
          return true;
        case 'nav.search':
          nav.setTab('search');
          return true;
        case 'nav.vfx':
          nav.setTab('vfx');
          return true;
        case 'nav.presets':
          nav.setTab('presets');
          return true;
        case 'nav.settings':
          nav.setTab('settings');
          return true;
        case 'recents.clear':
          recentsStore.reset();
          toast('info', 'Recent items cleared');
          return true;
      }
    },
    [vfx, lib, nav, host],
  );

  const execute = useCallback(
    async (item: CatalogItem, opts: ExecuteOptions = {}): Promise<boolean> => {
      const settings = settingsStore.get();
      if (item.kind === 'command') {
        const r = await runCommand(item.ref as CommandId);
        if (r !== undefined) recordUse(item.id);
        return r !== undefined;
      }
      if (item.kind === 'preset') {
        const r = await lib.applySlot(Number(item.ref));
        return r !== undefined;
      }
      const r = await guarded(
        () =>
          call<ApplyResult>(
            'apply',
            {
              kind: item.kind,
              name: item.name,
              matchName: item.matchName,
              placement: opts.placement ?? settings.transitionPlacement,
              transitionFrames: settings.transitionFrames,
              fallbackPlayhead: settings.fallbackPlayhead,
            },
            'apply',
          ),
        (res) => {
          recordUse(item.id);
          const where = res.targets.length === 1 ? res.targets[0] : plural(res.applied, 'clip');
          toast('success', item.name, `Applied to ${where}${res.failed.length ? ` · ${res.failed.length} failed` : ''}`);
        },
      );
      return r !== undefined;
    },
    [call, runCommand, lib],
  );

  return useMemo(() => ({ execute, runCommand }), [execute, runCommand]);
}
