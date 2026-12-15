import { useMemo } from 'react';
import { BUILTIN_CATALOG, COMMANDS, mergeInstalled, type CatalogItem } from '../lib/catalog';
import { shortcutRows } from '../lib/shortcuts';
import { useStore } from '../lib/store/createStore';
import { installedStore, presetsStore, settingsStore } from '../lib/store/stores';

export interface CatalogState {
  items: CatalogItem[];
  byId: Map<string, CatalogItem>;
  unverified: Set<string>;
}

export function useCatalog(): CatalogState {
  const { shortcuts } = useStore(settingsStore);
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
              shortcut: shortcuts[`preset.${i}`],
              ref: String(i),
              description: slot.effects.map((e) => e.name).join(' + '),
            },
          ],
    );
    const commands = COMMANDS.map((cmd) => {
      const row = shortcutRows.find(({ id }) => cmd.ref === id);
      return row ? { ...cmd, shortcut: shortcuts[row.id] } : cmd;
    });
    const items = [...presetItems, ...merged.items, ...commands];
    return { items, byId: new Map(items.map((i) => [i.id, i])), unverified: merged.unverified };
  }, [installed, presets, shortcuts]);
}
