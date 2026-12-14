import { useMemo } from 'react';
import { BUILTIN_CATALOG, COMMANDS, mergeInstalled, type CatalogItem } from '../lib/catalog';
import { useStore } from '../lib/store/createStore';
import { installedStore, presetsStore } from '../lib/store/stores';

export interface CatalogState {
  items: CatalogItem[];
  byId: Map<string, CatalogItem>;
  unverified: Set<string>;
}

export function useCatalog(): CatalogState {
  const installed = useStore(installedStore);
  const presets = useStore(presetsStore);
  return useMemo(() => {
    const merged = mergeInstalled(BUILTIN_CATALOG, installed?.lists ?? null);
    const presetItems: CatalogItem[] = presets.flatMap((slot, i) =>
      slot.effects.length === 0
        ? []
        : [
            {
              id: `preset.${i}`,
              kind: 'preset' as const,
              name: slot.name,
              matchName: '',
              category: `Preset Slot ${i + 1}`,
              keywords: slot.effects.map((e) => e.name),
              popularity: 6,
              source: 'preset' as const,
              shortcut: `Alt+${i + 1}`,
              ref: String(i),
              description: slot.effects.map((e) => e.name).join(' + '),
            },
          ],
    );
    const items = [...presetItems, ...merged.items, ...COMMANDS];
    return { items, byId: new Map(items.map((i) => [i.id, i])), unverified: merged.unverified };
  }, [installed, presets]);
}
