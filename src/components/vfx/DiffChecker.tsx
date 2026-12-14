import { AnimatePresence, motion } from 'framer-motion';
import { ChevronDown, Contrast, Diff, Eye, RotateCcw, ScanLine, SplitSquareHorizontal } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useVfx } from '../../app/actions';
import { useHost } from '../../app/HostProvider';
import type { CompareMode, ContrastLevel } from '../../lib/host';
import { useStore } from '../../lib/store/createStore';
import { settingsStore, updateSettings } from '../../lib/store/stores';
import { Button } from '../ui/Button';
import { cn } from '../ui/cn';
import { Kbd } from '../ui/Kbd';
import { fadeUp, spring } from '../ui/motion';
import { Segmented } from '../ui/Segmented';
import { Switch } from '../ui/Switch';
import { TrackDiagram } from './TrackDiagram';

function Row({ icon, title, hint, shortcut, children }: { icon: ReactNode; title: string; hint: string; shortcut?: string; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 py-2.5">
      <span className="grid h-7 w-7 shrink-0 place-items-center rounded-[8px] bg-white/[0.05] text-ink-200 ring-1 ring-white/[0.06]">{icon}</span>
      <div className="min-w-[120px] flex-1">
        <div className="flex items-center gap-2 text-[12.5px] font-medium text-ink-100">
          {title} {shortcut && <Kbd keys={shortcut} subtle />}
        </div>
        <div className="text-[11px] leading-snug text-ink-400">{hint}</div>
      </div>
      <div className="flex items-center gap-2">{children}</div>
    </div>
  );
}

export function DiffChecker() {
  const { context, busy } = useHost();
  const settings = useStore(settingsStore);
  const { diff, run, setBlend, setContrast, setCompare, restore } = useVfx();
  const [wipe, setWipe] = useState(diff?.comparePosition ?? 50);
  const [showHelp, setShowHelp] = useState(false);
  const wipeTimer = useRef<number>(0);

  useEffect(() => {
    if (diff?.compare === 'wipe') setWipe(diff.comparePosition);
  }, [diff?.compare, diff?.comparePosition]);

  const active = !!diff;
  const onWipe = (v: number) => {
    setWipe(v);
    window.clearTimeout(wipeTimer.current);
    wipeTimer.current = window.setTimeout(() => void setCompare('wipe', v, true), 140);
  };

  return (
    <motion.div {...fadeUp} transition={spring.smooth} className="flex flex-col gap-3 p-3">
      {/* hero */}
      <section className="glass noise relative overflow-hidden rounded-[16px] p-3.5">
        <div className="pointer-events-none absolute -right-10 -top-16 h-40 w-40 rounded-full bg-accent/25 blur-3xl" />
        <div className="relative flex items-start gap-3">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[10px] bg-gradient-to-b from-[#8b99ff] to-[#5562e8] text-white shadow-glow">
            <Diff className="h-[18px] w-[18px]" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <h2 className="text-[14px] font-semibold text-white">VFX Difference Checker</h2>
              <AnimatePresence mode="wait">
                <motion.span
                  key={active ? 'on' : 'off'}
                  initial={{ opacity: 0, scale: 0.8 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.8 }}
                  transition={spring.bouncy}
                  className={cn(
                    'flex items-center gap-1 rounded-full px-2 py-[2px] text-[10px] font-semibold uppercase tracking-wide',
                    active ? 'bg-mint/15 text-mint ring-1 ring-mint/30' : 'bg-white/[0.06] text-ink-400',
                  )}
                >
                  <span className={cn('h-1.5 w-1.5 rounded-full', active ? 'bg-mint shadow-[0_0_8px_#4ade9b]' : 'bg-ink-500')} />
                  {active ? 'Active' : 'Idle'}
                </motion.span>
              </AnimatePresence>
            </div>
            <p className="mt-0.5 text-[11.5px] leading-snug text-ink-300">VFX 검수 원클릭 — identical pixels turn black, every altered pixel lights up.</p>
          </div>
        </div>

        <div className="relative mt-3">
          <TrackDiagram diff={diff} selection={context?.selection ?? []} />
        </div>

        <Button
          variant="primary"
          size="lg"
          className="relative mt-3 w-full"
          loading={busy === 'diffRun'}
          onClick={() => void run()}
          icon={<ScanLine className="h-4 w-4" />}
        >
          <span>{active ? 'Re-run Difference Check' : 'Run Difference Check'}</span>
          <Kbd keys="Alt+D" className="ml-auto opacity-80" />
          <span className="shimmer pointer-events-none absolute inset-0 opacity-40" />
        </Button>
        {diff?.alignedFrom && (
          <p className="mt-2 text-[11px] text-ink-400">
            Aligned <span className="text-ink-200">{diff.vfx.name}</span> from {diff.alignedFrom.track < 0 ? 'the Project panel' : `V${diff.alignedFrom.track + 1} @ ${diff.alignedFrom.startSeconds.toFixed(2)}s`} → V{diff.vfx.track + 1}.
          </p>
        )}
      </section>

      {/* inspection controls */}
      <section className={cn('glass rounded-[16px] px-3.5 py-1 transition-opacity', !active && 'opacity-60')}>
        <div className="divide-y divide-white/[0.05]">
          <Row icon={<Diff className="h-3.5 w-3.5" />} title="Blend mode" hint="1-click A/B: Difference ↔ Normal on V2" shortcut="Alt+B">
            <Segmented
              ariaLabel="Blend mode"
              size="sm"
              disabled={!active}
              value={diff?.blend ?? 'difference'}
              onChange={(v) => void setBlend(v)}
              options={[
                { value: 'difference', label: 'Difference' },
                { value: 'normal', label: 'Normal' },
              ]}
            />
          </Row>
          <Row icon={<Contrast className="h-3.5 w-3.5" />} title="High-contrast" hint="Adjustment layer above with exposure gain — reveals faint residue" shortcut="Alt+H">
            <Segmented<ContrastLevel>
              ariaLabel="Gain level"
              size="sm"
              disabled={!active}
              value={diff?.contrast?.level ?? settings.contrastLevel}
              onChange={(level) => {
                updateSettings({ contrastLevel: level });
                if (diff?.contrast) void setContrast(true, level);
              }}
              options={[
                { value: 'low', label: '×4', title: 'Low gain' },
                { value: 'medium', label: '×8', title: 'Medium gain' },
                { value: 'high', label: '×16', title: 'High gain' },
              ]}
            />
            <Switch label="High-contrast inspection" disabled={!active} checked={!!diff?.contrast} onChange={(on) => void setContrast(on)} />
          </Row>
          <Row icon={<SplitSquareHorizontal className="h-3.5 w-3.5" />} title="Comparison view" hint="Split / wipe in the Program Monitor (Crop on V2)">
            <Segmented<CompareMode>
              ariaLabel="Comparison view"
              size="sm"
              disabled={!active}
              value={diff?.compare ?? 'off'}
              onChange={(m) => void setCompare(m, m === 'wipe' ? wipe : undefined)}
              options={[
                { value: 'off', label: 'Off' },
                { value: 'split', label: 'Split' },
                { value: 'wipe', label: 'Wipe' },
              ]}
            />
          </Row>
        </div>
        <AnimatePresence initial={false}>
          {diff?.compare === 'wipe' && (
            <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={spring.smooth} className="overflow-hidden">
              <div className="flex items-center gap-3 pb-3 pt-1">
                <Eye className="h-3.5 w-3.5 text-ink-400" />
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={wipe}
                  aria-label="Wipe position"
                  onChange={(e) => onWipe(Number(e.target.value))}
                  className="h-1 flex-1 cursor-pointer appearance-none rounded-full bg-white/10 accent-[#7c8cff]"
                />
                <span className="w-9 text-right font-mono text-[11px] text-ink-300">{wipe}%</span>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </section>

      <Button variant="danger" size="lg" className="w-full" loading={busy === 'diffRestore'} onClick={() => void restore()} icon={<RotateCcw className="h-4 w-4" />}>
        <span>Restore / Revert</span>
        <Kbd keys="Alt+R" className="ml-auto opacity-80" />
      </Button>

      <button type="button" onClick={() => setShowHelp((s) => !s)} className="flex items-center gap-1.5 self-start px-1 text-[11.5px] text-ink-400 hover:text-ink-200">
        <motion.span animate={{ rotate: showHelp ? 180 : 0 }} transition={spring.snappy}>
          <ChevronDown className="h-3.5 w-3.5" />
        </motion.span>
        How clips are paired
      </button>
      <AnimatePresence initial={false}>
        {showHelp && (
          <motion.ul
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={spring.smooth}
            className="-mt-1 list-disc space-y-1 overflow-hidden pl-6 pr-2 text-[11.5px] leading-snug text-ink-300"
          >
            <li>
              <b className="text-ink-100">VFX clip selected</b> (any track above V1): the original is the clip it overlaps most underneath.
            </li>
            <li>
              <b className="text-ink-100">Original + VFX selected</b>: the lower clip is the original.
            </li>
            <li>
              <b className="text-ink-100">Only the V1 original selected</b>: uses the clip above it, else the footage selected in the Project panel.
            </li>
            <li>The VFX version is moved to the track right above the original, start-aligned and trimmed to the same length, keeping its source in-point.</li>
            <li>High-contrast uses an Adjustment Layer from your project (File ▸ New ▸ Adjustment Layer, once).</li>
          </motion.ul>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
