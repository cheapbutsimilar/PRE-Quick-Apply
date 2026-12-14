import { AUDIO_EFFECTS } from './audioEffects';
import { AUDIO_TRANSITIONS, VIDEO_TRANSITIONS } from './transitions';
import { slug, type CatalogItem, type ItemKind } from './types';
import { VIDEO_EFFECTS } from './videoEffects';

export * from './types';
export { COMMANDS, type CommandId } from './commands';

export const BUILTIN_CATALOG: CatalogItem[] = [
  ...VIDEO_EFFECTS,
  ...AUDIO_EFFECTS,
  ...VIDEO_TRANSITIONS,
  ...AUDIO_TRANSITIONS,
];

/** Lists returned by the host's `listInstalled` command (display names as Premiere shows them, any locale). */
export interface InstalledLists {
  videoEffects: string[];
  audioEffects: string[];
  videoTransitions: string[];
  audioTransitions: string[];
}

const INSTALLED_KIND: [keyof InstalledLists, ItemKind, string][] = [
  ['videoEffects', 'video-effect', 'ivfx'],
  ['audioEffects', 'audio-effect', 'iafx'],
  ['videoTransitions', 'video-transition', 'ivtr'],
  ['audioTransitions', 'audio-transition', 'iatr'],
];

export interface MergedCatalog {
  items: CatalogItem[];
  /** Built-in ids whose display name was not reported by the host (missing or localized UI). */
  unverified: Set<string>;
}

/**
 * Merge Premiere's installed lists into the built-in catalog:
 *  - names that match a built-in item (case-insensitive) verify it
 *  - everything else (third-party plug-ins, localized names) becomes an `installed` item
 */
export function mergeInstalled(builtins: CatalogItem[], installed: InstalledLists | null): MergedCatalog {
  if (!installed) return { items: builtins, unverified: new Set() };
  const items: CatalogItem[] = [...builtins];
  const unverified = new Set<string>();
  for (const [key, kind, prefix] of INSTALLED_KIND) {
    const names = installed[key] ?? [];
    if (names.length === 0) continue;
    const byName = new Map(builtins.filter((b) => b.kind === kind).map((b) => [b.name.toLowerCase(), b]));
    const seen = new Set<string>();
    for (const raw of names) {
      const name = String(raw).trim();
      const lower = name.toLowerCase();
      if (!name || seen.has(lower)) continue;
      seen.add(lower);
      if (byName.has(lower)) continue;
      items.push({
        id: `${prefix}.${slug(name) || encodeURIComponent(name)}`,
        kind,
        name,
        matchName: '',
        category: 'Installed',
        popularity: 2,
        source: 'installed',
      });
    }
    for (const b of byName.values()) if (!seen.has(b.name.toLowerCase())) unverified.add(b.id);
  }
  return { items, unverified };
}
