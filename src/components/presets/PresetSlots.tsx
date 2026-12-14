import { AnimatePresence, motion } from 'framer-motion';
import { Download, Layers, Play, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useLibrary } from '../../app/actions';
import { useHost } from '../../app/HostProvider';
import { useStore } from '../../lib/store/createStore';
import { clearSlot, presetsStore, setSlot, type PresetSlot } from '../../lib/store/stores';
import { Button } from '../ui/Button';
import { cn } from '../ui/cn';
import { Kbd } from '../ui/Kbd';
import { fadeUp, spring } from '../ui/motion';

function SlotCard({ slot, index }: { slot: PresetSlot; index: number }) {
  const { capture, applySlot } = useLibrary();
  const { busy } = useHost();
  const [editing, setEditing] = useState(false);
  const empty = slot.effects.length === 0;

  return (
    <motion.div
      layout
      transition={spring.smooth}
      whileHover={{ y: -2 }}
      className={cn('glass group relative flex min-h-[112px] flex-col rounded-[14px] p-2.5', empty && 'border-dashed bg-transparent')}
    >
      <div className="flex items-center gap-2">
        <Kbd keys={`Alt+${index + 1}`} subtle={empty} />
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
            className="min-w-0 flex-1 rounded-md bg-black/30 px-1.5 py-0.5 text-[12px] text-white outline-none ring-1 ring-accent/50"
          />
        ) : (
          <button
            type="button"
            title={empty ? undefined : 'Double-click to rename'}
            onDoubleClick={() => !empty && setEditing(true)}
            className={cn('min-w-0 flex-1 truncate text-left text-[12.5px] font-medium', empty ? 'text-ink-400' : 'text-white')}
          >
            {empty ? 'Empty' : slot.name}
          </button>
        )}
        {!empty && (
          <button
            type="button"
            aria-label={`Clear slot ${index + 1}`}
            onClick={() => clearSlot(index)}
            className="rounded-md p-1 text-ink-400 opacity-0 transition-opacity hover:bg-white/10 hover:text-rose group-hover:opacity-100"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      <div className="mt-2 flex flex-1 flex-wrap content-start gap-1">
        <AnimatePresence initial={false}>
          {slot.effects.map((fx, i) => (
            <motion.span
              key={`${fx.matchName}-${i}`}
              initial={{ opacity: 0, scale: 0.8 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.8 }}
              transition={{ ...spring.bouncy, delay: i * 0.03 }}
              title={fx.params.map((p) => `${p.name}: ${Array.isArray(p.value) ? p.value.join(', ') : String(p.value)}`).join('\n')}
              className="rounded-[6px] bg-white/[0.06] px-1.5 py-[2px] text-[10.5px] text-ink-200 ring-1 ring-white/[0.06]"
            >
              {fx.name}
            </motion.span>
          ))}
        </AnimatePresence>
        {empty && <span className="text-[11px] leading-snug text-ink-500">Capture a clip's effect stack + values</span>}
      </div>

      <div className="mt-2 flex gap-1.5">
        {!empty && (
          <Button size="sm" variant="primary" className="flex-1" loading={busy === 'preset'} onClick={() => void applySlot(index)} icon={<Play className="h-3 w-3" />}>
            Apply
          </Button>
        )}
        <Button
          size="sm"
          variant={empty ? 'secondary' : 'ghost'}
          className={cn(empty && 'flex-1')}
          title={empty ? 'Capture effects of the selected clip' : 'Re-capture from the selected clip'}
          aria-label={empty ? `Capture into slot ${index + 1}` : `Re-capture slot ${index + 1}`}
          onClick={() => void capture(index)}
          icon={<Download className="h-3 w-3" />}
        >
          {empty ? 'Capture' : ''}
        </Button>
      </div>
      {slot.capturedFrom && <div className="mt-1.5 truncate text-[10px] text-ink-500">from {slot.capturedFrom}</div>}
    </motion.div>
  );
}

export function PresetSlots() {
  const slots = useStore(presetsStore);
  const used = slots.filter((s) => s.effects.length > 0).length;
  return (
    <motion.div {...fadeUp} transition={spring.smooth} className="flex flex-col gap-3 p-3">
      <div className="flex items-center gap-2 px-1">
        <Layers className="h-4 w-4 text-ink-300" />
        <h2 className="text-[13.5px] font-semibold text-white">Preset slots</h2>
        <span className="text-[11.5px] text-ink-400">{used}/9 used · searchable in the palette</span>
      </div>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(148px,1fr))] gap-2">
        {slots.map((slot, i) => (
          <SlotCard key={i} slot={slot} index={i} />
        ))}
      </div>
    </motion.div>
  );
}
