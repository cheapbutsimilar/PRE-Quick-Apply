import type { InstalledLists } from '../catalog';
import type { ContrastLevel, PresetEffect } from '../host/types';
import { defaultShortcuts, PRESET_SLOTS, readShortcuts, type Shortcuts } from '../shortcuts';
import { createStore } from './createStore';

/* ------------------------------ favorites ------------------------------ */

export const favoritesStore = createStore<string[]>([], 'favorites', (r) => (Array.isArray(r) ? r.filter((x) => typeof x === 'string') : []));

export function toggleFavorite(id: string): boolean {
  const has = favoritesStore.get().includes(id);
  favoritesStore.set((prev) => (has ? prev.filter((x) => x !== id) : [id, ...prev]));
  return !has;
}

/* ------------------------------ recents ------------------------------ */

export interface RecentEntry {
  id: string;
  count: number;
  last: number;
}

const MAX_RECENTS = 40;

export const recentsStore = createStore<RecentEntry[]>([], 'recents', (r) =>
  Array.isArray(r) ? (r as RecentEntry[]).filter((e) => e && typeof e.id === 'string') : [],
);

export function recordUse(id: string, now = Date.now()): void {
  recentsStore.set((prev) => {
    const hit = prev.find((e) => e.id === id);
    const entry: RecentEntry = { id, count: (hit?.count ?? 0) + 1, last: now };
    return [entry, ...prev.filter((e) => e.id !== id)].slice(0, MAX_RECENTS);
  });
}

/** Frecency boost (0–60): frequent and recent items float up in search results. */
export function frecencyBoosts(entries: readonly RecentEntry[], now = Date.now()): Map<string, number> {
  const out = new Map<string, number>();
  for (const e of entries) {
    const hours = (now - e.last) / 3_600_000;
    const recency = hours < 1 ? 1 : hours < 24 ? 0.7 : hours < 24 * 7 ? 0.4 : 0.15;
    out.set(e.id, Math.min(60, Math.round(Math.log2(1 + e.count) * 18 * recency + 10 * recency)));
  }
  return out;
}

/* ------------------------------ presets ------------------------------ */

export { PRESET_SLOTS };

export interface PresetSlot {
  name: string;
  effects: PresetEffect[];
  capturedFrom?: string;
  updatedAt?: number;
}

const emptySlots = (): PresetSlot[] => Array.from({ length: PRESET_SLOTS }, (_, i) => ({ name: `Slot ${i + 1}`, effects: [] }));

export const presetsStore = createStore<PresetSlot[]>(emptySlots(), 'presets', (r) => {
  const slots = emptySlots();
  if (Array.isArray(r)) r.slice(0, PRESET_SLOTS).forEach((s, i) => s && Array.isArray(s.effects) && (slots[i] = s as PresetSlot));
  return slots;
});

export function setSlot(index: number, slot: PresetSlot): void {
  presetsStore.set((prev) => prev.map((s, i) => (i === index ? slot : s)));
}

export function clearSlot(index: number): void {
  setSlot(index, { name: `Slot ${index + 1}`, effects: [] });
}

/* ------------------------------ settings ------------------------------ */

export interface Settings {
  shortcuts: Shortcuts;
  windowsHotkey: boolean;
  /** Opacity ▸ Blend Mode popup value for "Difference" (ExtendScript enum index). */
  blendDifference: number;
  blendNormal: number;
  contrastLevel: ContrastLevel;
  /** Project item to use for the inspection layer ('' = first Adjustment Layer found). */
  adjustmentName: string;
  transitionFrames: number;
  transitionPlacement: 'start' | 'end' | 'both';
  fallbackPlayhead: boolean;
  closePaletteOnApply: boolean;
  reduceMotion: boolean;
  showUnverified: boolean;
  /** Check GitHub Releases for a newer version on startup (at most every 12 h). */
  autoCheckUpdates: boolean;
  autoInstallUpdates: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  shortcuts: defaultShortcuts,
  windowsHotkey: true,
  blendDifference: 23,
  blendNormal: 0,
  contrastLevel: 'medium',
  adjustmentName: '',
  transitionFrames: 24,
  transitionPlacement: 'end',
  fallbackPlayhead: true,
  closePaletteOnApply: true,
  reduceMotion: false,
  showUnverified: true,
  autoCheckUpdates: true,
  autoInstallUpdates: false,
};

export const settingsStore = createStore<Settings>(DEFAULT_SETTINGS, 'settings', (r) => ({
  ...DEFAULT_SETTINGS,
  ...(r && typeof r === 'object' ? (r as Partial<Settings>) : {}),
  shortcuts: readShortcuts((r as Partial<Settings> | null)?.shortcuts),
}));

export function updateSettings(patch: Partial<Settings>): void {
  settingsStore.set((prev) => ({ ...prev, ...patch }));
}

/* ------------------------------ installed lists ------------------------------ */

export interface InstalledCache {
  lists: InstalledLists;
  syncedAt: number;
}

export const installedStore = createStore<InstalledCache | null>(null, 'installed');

/* ------------------------------ toasts (not persisted) ------------------------------ */

export type ToastTone = 'success' | 'error' | 'info';

export interface Toast {
  id: number;
  tone: ToastTone;
  title: string;
  detail?: string;
}

export const toastStore = createStore<Toast[]>([]);
let toastId = 0;

export function toast(tone: ToastTone, title: string, detail?: string, ms = tone === 'error' ? 5200 : 2600): number {
  const id = ++toastId;
  toastStore.set((prev) => [...prev.slice(-3), { id, tone, title, detail }]);
  setTimeout(() => dismissToast(id), ms);
  return id;
}

export function dismissToast(id: number): void {
  toastStore.set((prev) => prev.filter((t) => t.id !== id));
}
