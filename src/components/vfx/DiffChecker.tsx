import { ChevronRight, RotateCcw, ScanLine } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useVfx } from '../../app/actions';
import { useHost } from '../../app/HostProvider';
import type { CompareMode, ContrastLevel } from '../../lib/host';
import { useStore } from '../../lib/store/createStore';
import { settingsStore, updateSettings } from '../../lib/store/stores';
import { Button } from '../ui/Button';
import { cn } from '../ui/cn';
import { Kbd } from '../ui/Kbd';
import { Segmented } from '../ui/Segmented';
import { Switch } from '../ui/Switch';
import { TrackDiagram } from './TrackDiagram';

function Row({ title, hint, shortcut, children }: { title: string; hint: string; shortcut?: string; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 border-t border-ui-line py-2 first:border-t-0">
      <div className="min-w-[130px] flex-1">
        <div className="flex items-center gap-1.5 text-[12px] text-ui-text">
          {title} {shortcut && <Kbd keys={shortcut} />}
        </div>
        <div className="text-[11px] text-ui-muted">{hint}</div>
      </div>
      <div className="flex items-center gap-2">{children}</div>
    </div>
  );
}

export function DiffChecker() {
  const { host, context, busy } = useHost();
  const settings = useStore(settingsStore);
  const { diff, run, setBlend, setContrast, setCompare, restore } = useVfx();
  const [wipe, setWipe] = useState(diff?.comparePosition ?? 50);
  const [showHelp, setShowHelp] = useState(false);
  const wipeTimer = useRef<number>(0);

  useEffect(() => {
    if (diff?.compare === 'wipe') setWipe(diff.comparePosition);
    return () => window.clearTimeout(wipeTimer.current);
  }, [context?.sequence?.id, diff?.vfx.start, diff?.compare, diff?.comparePosition]);

  useEffect(() => {
    if (busy && busy !== 'diffCompareQuiet') window.clearTimeout(wipeTimer.current);
  }, [busy]);

  const active = !!diff;
  const blendOnly = host.kind === 'uxp';
  const onWipe = (v: number) => {
    setWipe(v);
    window.clearTimeout(wipeTimer.current);
    wipeTimer.current = window.setTimeout(() => void setCompare('wipe', v, true), 140);
  };

  return (
    <div className="flex flex-col gap-2.5 p-2.5">
      <section>
        <div className="flex items-baseline gap-2">
          <h2 className="text-[12px] font-semibold text-ui-text">VFX Difference Checker</h2>
          <span className={cn('ml-auto flex items-center gap-1 text-[11px]', active ? 'text-ui-text' : 'text-ui-muted')}>
            <span className={cn('h-1.5 w-1.5 rounded-full', active ? 'bg-ui-accent' : 'bg-ui-faint')} />
            {blendOnly ? 'V2 selection' : active ? 'Active' : 'Idle'}
          </span>
        </div>
        <p className="mt-0.5 text-[11px] text-ui-muted">VFX 검수 원클릭 — identical pixels go black, every change shows up.</p>
      </section>

      <TrackDiagram diff={diff} selection={context?.selection ?? []} />

      <Button variant="primary" size="lg" className="w-full" disabled={!!busy} loading={busy === 'diffRun'} onClick={() => void run()} icon={<ScanLine className="h-3.5 w-3.5" strokeWidth={1.75} />}>
        <span>{active ? 'Re-run Difference Check' : 'Run Difference Check'}</span>
        <Kbd keys={settings.shortcuts['diff.run']} onAccent className="ml-auto" />
      </Button>
      {diff?.alignedFrom && (
        <p className="-mt-1 text-[11px] text-ui-muted">
          Aligned {diff.vfx.name} from {diff.alignedFrom.track < 0 ? 'the Project panel' : `V${diff.alignedFrom.track + 1} @ ${diff.alignedFrom.startSeconds.toFixed(2)}s`} → V{diff.vfx.track + 1}
        </p>
      )}

      <section className={cn('rounded-md border border-ui-line bg-ui-panel px-2.5', !active && !blendOnly && 'opacity-60')}>
        {blendOnly ? (
          <Row title="Blend mode" hint="Select one V2 clip. Alignment and inspection tools require CEP." shortcut={settings.shortcuts['diff.toggleBlend']}>
            <Button size="sm" disabled={!!busy} onClick={() => void setBlend('toggle')}>Toggle blend</Button>
          </Row>
        ) : (
          <>
            <Row title="Blend mode" hint="A/B: Difference ↔ Normal on the VFX clip" shortcut={settings.shortcuts['diff.toggleBlend']}>
              <Segmented
                ariaLabel="Blend mode"
                disabled={!active || !!busy}
                value={diff?.blend ?? 'difference'}
                onChange={(v) => void setBlend(v)}
                options={[
                  { value: 'difference', label: 'Difference' },
                  { value: 'normal', label: 'Normal' },
                ]}
              />
            </Row>
            <Row title="High-contrast" hint="Adjustment layer above with exposure gain" shortcut={settings.shortcuts['diff.contrast']}>
              <Segmented<ContrastLevel>
                ariaLabel="Gain level"
                disabled={!active || !!busy}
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
              <Switch label="High-contrast inspection" disabled={!active || !!busy} checked={!!diff?.contrast} onChange={(on) => void setContrast(on)} />
            </Row>
            <Row title="Comparison view" hint="Split / wipe in the Program Monitor (Crop on VFX)">
              <Segmented<CompareMode>
                ariaLabel="Comparison view"
                disabled={!active || !!busy}
                value={diff?.compare ?? 'off'}
                onChange={(m) => void setCompare(m, m === 'wipe' ? wipe : undefined)}
                options={[
                  { value: 'off', label: 'Off' },
                  { value: 'split', label: 'Split' },
                  { value: 'wipe', label: 'Wipe' },
                ]}
              />
            </Row>
            {diff?.compare === 'wipe' && (
              <div className="flex items-center gap-2 border-t border-ui-line py-2">
                <span className="text-[11px] text-ui-muted">Wipe</span>
                <input type="range" min={0} max={100} value={wipe} aria-label="Wipe position" onChange={(e) => onWipe(Number(e.target.value))} className="nle-range flex-1" />
                <span className="w-8 text-right font-mono text-[11px] text-ui-dim">{wipe}%</span>
              </div>
            )}
          </>
        )}
      </section>

      <Button variant="secondary" size="lg" className="w-full" disabled={!!busy} loading={busy === 'diffRestore'} onClick={() => void restore()} icon={<RotateCcw className="h-3.5 w-3.5" strokeWidth={1.75} />}>
        <span>Restore / Revert</span>
        <Kbd keys={settings.shortcuts['diff.restore']} className="ml-auto" />
      </Button>

      {!blendOnly && <button type="button" onClick={() => setShowHelp((s) => !s)} aria-expanded={showHelp} className="flex items-center gap-1 self-start text-[11px] text-ui-muted hover:text-ui-text">
        <ChevronRight className={cn('h-3 w-3 transition-transform', showHelp && 'rotate-90')} />
        How clips are paired
      </button>}
      {showHelp && (
        <ul className="-mt-1 list-disc space-y-1 pl-5 text-[11px] text-ui-dim marker:text-ui-faint">
          <li>VFX clip selected (above V1): the original is the clip it overlaps most underneath.</li>
          <li>Original + VFX selected: the lower clip is the original.</li>
          <li>Only the V1 original selected: uses the clip above it, else the footage selected in the Project panel.</li>
          <li>Re-run keeps the tracked pair; adjustment layers (PQA Inspect) are never treated as VFX.</li>
          <li>High-contrast needs one Adjustment Layer in the project (File › New › Adjustment Layer).</li>
        </ul>
      )}
    </div>
  );
}
