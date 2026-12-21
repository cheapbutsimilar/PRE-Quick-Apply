export const PRESET_SLOTS = 9;

const actions = {
  'palette.open': ['Quick Apply', 'Shift+C'],
  'diff.run': ['Run Difference Check', 'Alt+D'],
  'diff.toggleBlend': ['Difference / Normal', 'Alt+B'],
  'diff.contrast': ['High contrast', 'Alt+H'],
  'diff.restore': ['Restore', 'Alt+R'],
} as const;

export type ShortcutId = keyof typeof actions | `preset.${number}`;
export type Shortcuts = Record<ShortcutId, string>;
export const shortcutRows: { id: ShortcutId; label: string; initial: string }[] = [
  ...Object.entries(actions).map(([id, [label, initial]]) => ({ id: id as keyof typeof actions, label, initial })),
  ...Array.from({ length: PRESET_SLOTS }, (_, i) => ({
    id: `preset.${i}` as const, label: `Preset slot ${i + 1}`, initial: `Alt+${i + 1}`,
  })),
];
export const defaultShortcuts = Object.fromEntries(shortcutRows.map(({ id, initial }) => [id, initial])) as Shortcuts;

// Ctrl represents the primary modifier (Command on macOS), like Kbd.
const reserved = ['Ctrl+K', 'Ctrl+D', 'Ctrl+N', 'Ctrl+P', 'Ctrl+1', 'Ctrl+2', 'Ctrl+3', 'Ctrl+4',
  'Ctrl+A', 'Ctrl+C', 'Ctrl+V', 'Ctrl+X', 'Ctrl+Z', 'Ctrl+Y', 'Ctrl+Shift+Z'];
export const isMac = () => /mac/i.test(navigator.platform);

export function chordFor(event: KeyboardEvent): string | null {
  if (event.isComposing || event.keyCode === 229 || event.getModifierState?.('AltGraph')) return null;
  if (isMac() ? event.ctrlKey : event.metaKey) return null;
  const key = event.code ? event.code.replace(/^(Key|Digit)/, '') : event.key === ' ' ? 'Space' : event.key?.toUpperCase();
  if (!/^(?:[A-Z0-9]|Space|F[1-9]|F1[0-2])$/.test(key)) return null;
  return [event.ctrlKey || event.metaKey ? 'Ctrl' : '', event.altKey ? 'Alt' : '', event.shiftKey ? 'Shift' : '', key].filter(Boolean).join('+');
}

export function shortcutError(value: string): string | null {
  if (!/^(?=.+\+|F\d)(Ctrl\+)?(Alt\+)?(Shift\+)?([A-Z0-9]|Space|F[1-9]|F1[0-2])$/.test(value)) {
    return 'Use a modifier with A–Z, 0–9 or Space, or use F1–F12.';
  }
  if (reserved.includes(value)) return 'Reserved for navigation or editing.';
  return null;
}

export function bindingError(value: string, id: ShortcutId, bindings: Shortcuts): string | null {
  const error = shortcutError(value);
  if (error) return error;
  const other = shortcutRows.find((row) => row.id !== id && bindings[row.id] === value);
  return other ? `Already used by ${other.label}.` : null;
}

export function readShortcuts(raw: unknown): Shortcuts {
  const result = { ...defaultShortcuts };
  if (!raw || typeof raw !== 'object') return result;
  const saved = raw as Partial<Shortcuts>;
  // Apply valid overrides together so exchanging two defaults survives a reload.
  for (const { id } of shortcutRows) {
    const value = saved[id];
    if (typeof value === 'string') result[id] = value;
  }
  // Reverting an invalid key may reclaim another override. Defaults are unique.
  let changed;
  do {
    changed = false;
    for (const { id, initial } of shortcutRows) {
      if (result[id] !== initial && bindingError(result[id], id, result)) {
        result[id] = initial;
        changed = true;
      }
    }
  } while (changed);
  return result;
}
