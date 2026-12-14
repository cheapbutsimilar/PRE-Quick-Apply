import { AnimatePresence, motion } from 'framer-motion';
import type { DiffSummary, SelectionInfo } from '../../lib/host';
import { cn } from '../ui/cn';
import { spring } from '../ui/motion';

interface Lane {
  key: string;
  track: number;
  name: string;
  role: 'original' | 'vfx' | 'inspect' | 'selected';
  badge?: string;
  split?: number | null;
}

const ROLE_STYLE: Record<Lane['role'], string> = {
  original: 'from-[#3a4256] to-[#2a3040] ring-white/10 text-ink-100',
  vfx: 'from-[#7c8cff] to-[#5562e8] ring-[#a5b0ff]/40 text-white shadow-[0_6px_24px_-8px_rgba(124,140,255,0.8)]',
  inspect: 'from-[#fbbf5a] to-[#e39a2a] ring-[#fcd68f]/40 text-ink-950',
  selected: 'from-white/[0.12] to-white/[0.05] ring-white/15 text-ink-100',
};

/** Mini timeline showing what the checker did (or will act on). */
export function TrackDiagram({ diff, selection }: { diff: DiffSummary | null; selection: SelectionInfo[] }) {
  let lanes: Lane[];
  if (diff) {
    lanes = [
      { key: 'orig', track: diff.original.track, name: diff.original.name, role: 'original', badge: 'Original' },
      {
        key: 'vfx',
        track: diff.vfx.track,
        name: diff.vfx.name,
        role: 'vfx',
        badge: diff.blend === 'difference' ? 'Difference' : 'Normal',
        split: diff.compare === 'off' ? null : diff.comparePosition,
      },
    ];
    if (diff.contrast) lanes.push({ key: 'insp', track: diff.contrast.track, name: 'PQA Inspect', role: 'inspect', badge: `Gain · ${diff.contrast.level}` });
  } else {
    lanes = selection
      .filter((s) => s.type === 'video')
      .slice(0, 3)
      .map((s, i) => ({ key: `sel-${i}-${s.name}`, track: s.track, name: s.name, role: 'selected' as const, badge: 'Selected' }));
  }
  const maxTrack = Math.max(2, ...lanes.map((l) => l.track));
  const tracks = Array.from({ length: maxTrack + 1 }, (_, i) => maxTrack - i);

  return (
    <div className="rounded-[12px] bg-black/30 p-2 ring-1 ring-white/[0.05]">
      {tracks.map((t) => {
        const lane = lanes.find((l) => l.track === t);
        return (
          <div key={t} className="flex h-8 items-center gap-2">
            <span className={cn('w-7 shrink-0 rounded-[5px] py-0.5 text-center font-mono text-[10px]', lane ? 'bg-white/[0.08] text-ink-100' : 'text-ink-500')}>V{t + 1}</span>
            <div className="relative h-6 flex-1 rounded-[6px] bg-white/[0.025]">
              <AnimatePresence>
                {lane && (
                  <motion.div
                    key={lane.key}
                    layout
                    initial={{ opacity: 0, x: lane.role === 'vfx' ? 24 : 0, scaleX: 0.92 }}
                    animate={{ opacity: 1, x: 0, scaleX: 1 }}
                    exit={{ opacity: 0, scaleX: 0.9 }}
                    transition={spring.smooth}
                    style={{ originX: 0 }}
                    className={cn('absolute inset-0 flex items-center gap-2 overflow-hidden rounded-[6px] bg-gradient-to-b px-2 ring-1', ROLE_STYLE[lane.role])}
                  >
                    <span className="truncate text-[11px] font-medium">{lane.name}</span>
                    {lane.badge && (
                      <span className={cn('ml-auto shrink-0 rounded-[4px] px-1.5 py-[1px] text-[9.5px] font-semibold uppercase tracking-wide', lane.role === 'inspect' ? 'bg-black/20' : 'bg-black/25')}>
                        {lane.badge}
                      </span>
                    )}
                    {lane.split != null && (
                      <motion.span
                        layout
                        transition={spring.smooth}
                        className="absolute inset-y-0 right-0 bg-[repeating-linear-gradient(135deg,rgba(0,0,0,0.35)_0_4px,rgba(0,0,0,0.15)_4px_8px)]"
                        style={{ width: `${100 - lane.split}%` }}
                        title="Cropped (comparison view)"
                      />
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        );
      })}
      {!diff && lanes.length === 0 && <div className="px-1 pb-1 pt-1.5 text-[11px] text-ink-400">Select the VFX clip in the Timeline — or the original on V1 plus the VFX footage in the Project panel.</div>}
    </div>
  );
}
