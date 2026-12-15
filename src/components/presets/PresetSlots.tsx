import { Download, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useLibrary } from '../../app/actions';
import { useHost } from '../../app/HostProvider';
import { useStore } from '../../lib/store/createStore';
import { clearSlot, presetsStore, settingsStore, setSlot, type PresetSlot } from '../../lib/store/stores';
import { Button } from '../ui/Button';
import { cn } from '../ui/cn';
import { Kbd } from '../ui/Kbd';

function SlotRow({ slot, index }: { slot: PresetSlot; index: number }) {
  const { shortcuts } = useStore(settingsStore);
  const { capture, applySlot } = useLibrary();
  const { busy } = useHost();
  const [editing, setEditing] = useState(false);
  const empty = slot.effects.length === 0;

  return (
    <div className="group flex items-center gap-2 border-t border-ui-line px-2.5 py-1.5 first:border-t-0">
      <Kbd keys={shortcuts[`preset.${index}`]} className="min-w-[36px] justify-center" />
      <div className="min-w-0 flex-1">
        {editing ? (
          <input
            autoFocus
            defaultValue={slot.name}
            aria-label="Preset name"
            onBlur={(e) => {
              setSlot(index, { ...slot, name: e.target.value.trim() || slot.name });
              setEditing(false);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === 'Escape') (e.target as HTMLInputElement).blur();
            }}
            className="h-5 w-full rounded-sm border border-ui-accent bg-ui-field px-1 text-[12px] text-ui-text outline-none"
          />
        ) : (
          <button
            type="button"
            title={empty ? undefined : 'Double-click to rename'}
            onDoubleClick={() => !empty && setEditing(true)}
            className={cn('block w-full truncate text-left text-[12px]', empty ? 'text-ui-faint' : 'text-ui-text')}
          >
            {empty ? 'Empty' : slot.name}
          </button>
        )}
        <div
          className="truncate text-[11px] text-ui-muted"
          title={slot.effects.map((fx) => `${fx.name}: ${fx.params.map((p) => `${p.name}=${Array.isArray(p.value) ? p.value.join(',') : String(p.value)}`).join(', ')}`).join('\n')}
        >
          {empty ? 'Capture the effect stack of the selected clip' : `${slot.effects.map((e) => e.name).join(', ')}${slot.capturedFrom ? ` — from ${slot.capturedFrom}` : ''}`}
        </div>
      </div>
      {!empty && (
        <Button size="sm" variant="secondary" loading={busy === 'preset'} onClick={() => void applySlot(index)}>
          Apply
        </Button>
      )}
      <Button
        size="sm"
        variant={empty ? 'secondary' : 'ghost'}
        title={empty ? 'Capture effects of the selected clip' : 'Re-capture from the selected clip'}
        aria-label={empty ? `Capture into slot ${index + 1}` : `Re-capture slot ${index + 1}`}
        onClick={() => void capture(index)}
        icon={<Download className="h-3 w-3" strokeWidth={1.75} />}
      >
        {empty ? 'Capture' : null}
      </Button>
      {!empty && (
        <button type="button" aria-label={`Clear slot ${index + 1}`} onClick={() => clearSlot(index)} className="text-ui-faint opacity-0 hover:text-ui-text group-hover:opacity-100">
          <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
        </button>
      )}
    </div>
  );
}

export function PresetSlots() {
  const slots = useStore(presetsStore);
  const used = slots.filter((s) => s.effects.length > 0).length;
  return (
    <div className="flex flex-col gap-2 p-2.5">
      <div className="flex items-baseline gap-2">
        <h2 className="text-[12px] font-semibold text-ui-text">Preset slots</h2>
        <span className="text-[11px] text-ui-muted">{used}/9 used · also searchable in Quick Apply</span>
      </div>
      <div className="rounded-md border border-ui-line bg-ui-panel">
        {slots.map((slot, i) => (
          <SlotRow key={i} slot={slot} index={i} />
        ))}
      </div>
    </div>
  );
}
