import type { CatalogItem } from './types';

export type CommandId =
  | 'diff.run'
  | 'diff.toggleBlend'
  | 'diff.contrast'
  | 'diff.split'
  | 'diff.wipe'
  | 'diff.compareOff'
  | 'diff.restore'
  | 'sync.installed'
  | 'preset.capture'
  | 'palette.open'
  | 'nav.search'
  | 'nav.vfx'
  | 'nav.presets'
  | 'nav.settings'
  | 'recents.clear';

interface CommandDef {
  id: CommandId;
  name: string;
  category: string;
  keywords?: string[];
  description?: string;
  shortcut?: string;
  popularity?: number;
}

const DEFS: CommandDef[] = [
  {
    id: 'diff.run',
    name: 'VFX: Run Difference Check',
    category: 'VFX Checker',
    keywords: ['difference', 'qc', 'compare', 'review', '검수', '차이', 'diff'],
    description: 'Align VFX over the original on V2 and set blend mode to Difference',
    shortcut: 'Alt+D',
    popularity: 9,
  },
  {
    id: 'diff.toggleBlend',
    name: 'VFX: Toggle Difference / Normal',
    category: 'VFX Checker',
    keywords: ['blend mode', 'ab', 'flip'],
    shortcut: 'Alt+B',
    popularity: 6,
  },
  {
    id: 'diff.contrast',
    name: 'VFX: Toggle High-Contrast Inspection',
    category: 'VFX Checker',
    keywords: ['exposure', 'boost', 'gain', 'curves', 'adjustment layer', '대비'],
    shortcut: 'Alt+H',
    popularity: 6,
  },
  {
    id: 'diff.split',
    name: 'VFX: Comparison — Split View',
    category: 'VFX Checker',
    keywords: ['side by side', 'before after', 'program monitor'],
    popularity: 5,
  },
  {
    id: 'diff.wipe',
    name: 'VFX: Comparison — Wipe',
    category: 'VFX Checker',
    keywords: ['slider', 'before after', 'program monitor'],
    popularity: 4,
  },
  { id: 'diff.compareOff', name: 'VFX: Comparison — Off', category: 'VFX Checker', popularity: 2 },
  {
    id: 'diff.restore',
    name: 'VFX: Restore / Revert',
    category: 'VFX Checker',
    keywords: ['normal', 'undo', 'reset', 'clean up', '복구', '원복'],
    shortcut: 'Alt+R',
    popularity: 8,
  },
  {
    id: 'sync.installed',
    name: 'Sync Installed Effects',
    category: 'Library',
    keywords: ['refresh', 'third party', 'plugins', 'scan'],
    description: 'Pull the effect / transition lists from Premiere (adds third-party & localized names)',
    popularity: 3,
  },
  {
    id: 'preset.capture',
    name: 'Presets: Capture Selected Clip → Next Free Slot',
    category: 'Presets',
    keywords: ['save', 'store', 'effect stack'],
    popularity: 4,
  },
  {
    id: 'palette.open',
    name: 'Open Floating Quick-Apply Palette',
    category: 'Window',
    keywords: ['window', 'modeless', 'popup'],
    popularity: 2,
  },
  { id: 'nav.search', name: 'Go to Search', category: 'Navigate', shortcut: 'Ctrl+1', popularity: 1 },
  { id: 'nav.vfx', name: 'Go to VFX Checker', category: 'Navigate', shortcut: 'Ctrl+2', popularity: 1 },
  { id: 'nav.presets', name: 'Go to Preset Slots', category: 'Navigate', shortcut: 'Ctrl+3', popularity: 1 },
  { id: 'nav.settings', name: 'Go to Settings', category: 'Navigate', shortcut: 'Ctrl+4', popularity: 1 },
  { id: 'recents.clear', name: 'Clear Recent Items', category: 'Library', popularity: 1 },
];

export const COMMANDS: CatalogItem[] = DEFS.map((d) => ({
  id: `cmd.${d.id}`,
  kind: 'command',
  name: d.name,
  matchName: '',
  category: d.category,
  keywords: d.keywords,
  description: d.description,
  shortcut: d.shortcut,
  popularity: d.popularity ?? 1,
  source: 'command',
  ref: d.id,
}));
