export type ItemKind =
  | 'video-effect'
  | 'audio-effect'
  | 'video-transition'
  | 'audio-transition'
  | 'preset'
  | 'command';

export type ItemSource = 'builtin' | 'installed' | 'preset' | 'command';

export interface CatalogItem {
  /** Stable id used for favorites / recents. */
  id: string;
  kind: ItemKind;
  /** English display name (what QE `get*ByName` expects on an English UI). */
  name: string;
  /** Premiere matchName — language independent, used by UXP and as a QE fallback. Empty for name-only items. */
  matchName: string;
  category: string;
  /** Extra search terms / aliases. */
  keywords?: string[];
  /** 0–10, tie-breaker for ranking ("l c" → Lumetri Color before Leave Color). */
  popularity?: number;
  source: ItemSource;
  description?: string;
  /** Display-only shortcut hint. */
  shortcut?: string;
  /** For preset items: slot index. For command items: command id. */
  ref?: string;
}

export const KIND_LABEL: Record<ItemKind, string> = {
  'video-effect': 'Video Effect',
  'audio-effect': 'Audio Effect',
  'video-transition': 'Video Transition',
  'audio-transition': 'Audio Transition',
  preset: 'Preset',
  command: 'Command',
};

const KIND_GROUP: Record<ItemKind, string> = {
  'video-effect': 'Video Effects',
  'audio-effect': 'Audio Effects',
  'video-transition': 'Video Transitions',
  'audio-transition': 'Audio Transitions',
  preset: 'Presets',
  command: 'Commands',
};

/** "Video Effects > Blur & Sharpen" — the Effects-panel path shown on the right of each row. */
export function itemPath(item: Pick<CatalogItem, 'kind' | 'category'>): string {
  return `${KIND_GROUP[item.kind]} > ${item.category}`;
}

export type CatalogFilter = 'all' | 'video' | 'audio' | 'transitions' | 'presets' | 'commands';

export const FILTERS: { id: CatalogFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'video', label: 'Video' },
  { id: 'audio', label: 'Audio' },
  { id: 'transitions', label: 'Transitions' },
  { id: 'presets', label: 'Presets' },
  { id: 'commands', label: 'Commands' },
];

export function matchesFilter(item: CatalogItem, filter: CatalogFilter): boolean {
  switch (filter) {
    case 'all':
      return true;
    case 'video':
      return item.kind === 'video-effect';
    case 'audio':
      return item.kind === 'audio-effect';
    case 'transitions':
      return item.kind === 'video-transition' || item.kind === 'audio-transition';
    case 'presets':
      return item.kind === 'preset';
    case 'commands':
      return item.kind === 'command';
  }
}

export function slug(s: string): string {
  return s
    .toLowerCase()
    .replace(/&/g, 'and')
    .replace(/[^a-z0-9ㄱ-힝]+/g, '-')
    .replace(/^-+|-+$/g, '');
}
