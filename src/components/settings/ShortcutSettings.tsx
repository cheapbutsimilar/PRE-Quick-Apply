import { RotateCcw } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useHost } from '../../app/HostProvider';
import { bindingError, chordFor, defaultShortcuts, shortcutRows, type ShortcutId } from '../../lib/shortcuts';
import { useStore } from '../../lib/store/createStore';
import { settingsStore, updateSettings } from '../../lib/store/stores';
import { formatKeys } from '../ui/Kbd';

export function ShortcutSettings() {
  const { host } = useHost();
  const { shortcuts } = useStore(settingsStore);
  const [capture, setCapture] = useState<ShortcutId | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!capture) return;
    host.registerShortcuts?.(shortcuts, true);
    return () => host.registerShortcuts?.(settingsStore.get().shortcuts);
  }, [host, shortcuts, capture]);

  function assign(id: ShortcutId, value: string) {
    const problem = bindingError(value, id, shortcuts);
    setError(problem);
    if (problem) return false;
    updateSettings({ shortcuts: { ...shortcuts, [id]: value } });
    return true;
  }

  return (
    <div className="border-t border-ui-line py-2">
      <p className="mb-1 text-[11px] text-ui-muted">Select a key and press a new combination. Esc cancels. VFX and preset keys work in the panel.</p>
      {shortcutRows.map(({ id, label, initial }) => (
        <div key={id} className="flex flex-wrap items-center gap-1 py-0.5">
          <span className="min-w-[90px] flex-1 text-[11.5px] text-ui-text">{label}</span>
          <input
            aria-label={`${label} shortcut`}
            readOnly
            value={capture === id ? 'Press keys…' : formatKeys(shortcuts[id])}
            onFocus={() => { setCapture(id); setError(null); }}
            onBlur={() => { setCapture(null); setError(null); }}
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key === 'Tab') return;
              e.preventDefault();
              if (e.key === 'Escape') return e.currentTarget.blur();
              if (e.repeat || e.nativeEvent.isComposing || ['Control', 'Meta', 'Alt', 'Shift'].includes(e.key)) return;
              if (assign(id, chordFor(e.nativeEvent) ?? '')) e.currentTarget.blur();
            }}
            className="h-6 w-28 cursor-pointer rounded-md border border-ui-line2 bg-ui-field text-center text-[11px] text-ui-text outline-none focus:border-ui-accent"
          />
          <button type="button" aria-label={`Reset ${label} shortcut`} title={`Reset to ${formatKeys(initial)}`}
            className="grid h-6 w-6 place-items-center text-ui-muted hover:text-ui-text disabled:opacity-30"
            disabled={shortcuts[id] === initial} onClick={() => assign(id, initial)}>
            <RotateCcw className="h-3 w-3" />
          </button>
          {error && capture === id && <p role="alert" className="w-full text-[11px] text-ui-danger">{error}</p>}
        </div>
      ))}
      {error && !capture && <p role="alert" className="text-[11px] text-ui-danger">{error}</p>}
      <button type="button" className="mt-1 text-[11px] text-ui-dim hover:text-ui-text"
        onClick={() => { setError(null); updateSettings({ shortcuts: defaultShortcuts }); }}>
        Reset all shortcuts
      </button>
    </div>
  );
}
