import { motion } from 'framer-motion';
import { Clapperboard, FolderOpen, MonitorPlay, RotateCcw } from 'lucide-react';
import { useMemo, useRef, useState, useSyncExternalStore, type CSSProperties, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { useHost } from '../../app/HostProvider';
import { blendCss, blendLabel } from '../../lib/blendModes';
import { getMockProject, resetMockProject } from '../../lib/host/mockAdapter';
import { sceneUrl } from '../../mock/mediaScenes';
import { TPS, type Sequence, type TrackItem } from '../../mock/premiereDom';
import { cn } from '../ui/cn';
import { ease } from '../ui/motion';

const num = (v: unknown, d = 0) => (typeof v === 'number' ? v : d);

/** Translate a clip's components into CSS (filter / blend / crop / opacity). */
function clipStyle(item: TrackItem): { style: CSSProperties; filter: string } {
  const filters: string[] = [];
  let style: CSSProperties = {};
  for (const c of item.componentList) {
    const p = (n: string) => c.param(n);
    switch (c.matchName) {
      case 'AE.ADBE Opacity':
        style = { ...style, opacity: num(p('Opacity'), 100) / 100, mixBlendMode: blendCss(num(p('Blend Mode'))) as CSSProperties['mixBlendMode'] };
        break;
      case 'AE.ADBE Crop': {
        const [l, t, r, b] = ['Left', 'Top', 'Right', 'Bottom'].map((k) => num(p(k)));
        if (l || t || r || b) style = { ...style, clipPath: `inset(${t}% ${r}% ${b}% ${l}%)` };
        break;
      }
      case 'AE.ADBE Easy Levels2':
        filters.push(`brightness(${(255 / Math.max(1, num(p('(RGB) White Input Level'), 255))).toFixed(2)})`);
        break;
      case 'AE.ADBE Brightness & Contrast 2':
        filters.push(`brightness(${1 + num(p('Brightness')) / 100}) contrast(${1 + num(p('Contrast')) / 100})`);
        break;
      case 'AE.ADBE ProcAmp':
        filters.push(`brightness(${1 + num(p('Brightness')) / 100}) contrast(${num(p('Contrast'), 100) / 100}) saturate(${num(p('Saturation'), 100) / 100}) hue-rotate(${num(p('Hue'))}deg)`);
        break;
      case 'AE.ADBE Gaussian Blur 2':
        if (num(p('Blurriness')) > 0) filters.push(`blur(${num(p('Blurriness')) / 12}px)`);
        break;
      case 'AE.ADBE Lumetri':
        filters.push(`brightness(${2 ** num(p('Exposure'))}) saturate(${num(p('Saturation'), 100) / 100 + 0.25}) contrast(1.08)`);
        break;
      case 'AE.ADBE Black&White':
        filters.push('grayscale(1)');
        break;
      case 'AE.ADBE Tint':
        filters.push(`grayscale(${num(p('Amount to Tint'), 100) / 100})`);
        break;
      case 'AE.ADBE Invert':
        filters.push('invert(1)');
        break;
      case 'AE.ADBE Horizontal Flip':
        style = { ...style, transform: 'scaleX(-1)' };
        break;
      case 'AE.ADBE Vertical Flip':
        style = { ...style, transform: 'scaleY(-1)' };
        break;
      case 'AE.ADBE Sharpen':
        filters.push('contrast(1.1)');
        break;
    }
  }
  return { style, filter: filters.join(' ') };
}

function ProgramMonitor({ seq }: { seq: Sequence }) {
  const t = seq.playheadTicks;
  let node: ReactNode = null;
  seq.vTracks.forEach((track, ti) => {
    const clip = track.items.find((i) => !i.disabled && t >= i.startTicks && t < i.endTicks);
    if (!clip) return;
    const { style, filter } = clipStyle(clip);
    if (clip.projectItem.adjustment) {
      node = (
        <div key={`adj-${ti}`} className="absolute inset-0 isolate" style={{ ...style, mixBlendMode: undefined, filter }}>
          {node}
        </div>
      );
      return;
    }
    const url = clip.projectItem.media ? sceneUrl(clip.projectItem.media.key) : null;
    node = (
      <>
        {node}
        <div key={`v-${ti}`} className="absolute inset-0" style={{ ...style, filter: filter || undefined }}>
          {url && <img src={url} alt={clip.name} draggable={false} className="h-full w-full select-none object-cover" />}
        </div>
      </>
    );
  });
  return <div className="absolute inset-0 isolate overflow-hidden bg-black">{node}</div>;
}

const tc = (ticks: number, fps: number) => {
  const totalFrames = Math.round((ticks / TPS) * fps);
  const f = totalFrames % fps;
  const s = Math.floor(totalFrames / fps);
  return `00:00:${String(s).padStart(2, '0')}:${String(f).padStart(2, '0')}`;
};

export function MockPremiere() {
  const { refresh } = useHost();
  const [demo, setDemo] = useState(getMockProject);
  const { sim } = demo;
  useSyncExternalStore(sim.subscribe, sim.getVersion);
  const seq = sim.sequence!;
  const rulerRef = useRef<HTMLDivElement>(null);
  const span = Math.max(10 * TPS, seq.end ? Number(seq.end.ticks) * 1.1 : 0);
  const pct = (ticks: number) => `${(ticks / span) * 100}%`;
  const v = sim.version;
  const recent = useMemo(() => sim.log.slice(-4).reverse(), [sim, v]);

  const scrub = (e: ReactPointerEvent<HTMLDivElement>) => {
    const r = rulerRef.current!.getBoundingClientRect();
    const x = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
    seq.setPlayerPosition(Math.round(x * span));
  };

  const select = (item: TrackItem, additive: boolean) => {
    if (!additive) sim.clearSelection();
    item.setSelected(additive ? !item.isSelected() : true);
    void refresh();
  };

  const tracks = [...seq.vTracks.map((t, i) => ({ t, label: `V${i + 1}` })).reverse(), ...seq.aTracks.map((t, i) => ({ t, label: `A${i + 1}` }))];

  return (
    <div className="flex h-full min-h-0 flex-col gap-3 p-4">
      <div className="flex items-center gap-2">
        <Clapperboard className="h-3.5 w-3.5 text-ui-muted" strokeWidth={1.75} />
        <h2 className="text-[12px] font-semibold text-ui-text">Mock Premiere Pro</h2>
        <span className="truncate text-[11px] text-ui-muted">runs the real <code className="text-ui-dim">jsx/host.jsx</code> against a simulated ExtendScript + QE DOM</span>
        <button
          type="button"
          onClick={() => {
            setDemo(resetMockProject());
            void refresh();
          }}
          className="ml-auto flex items-center gap-1.5 rounded-lg px-2 py-1 text-[11.5px] text-ui-muted border border-ui-line hover:bg-ui-hover hover:text-ui-text"
        >
          <RotateCcw className="h-3 w-3" /> Reset scene
        </button>
      </div>

      <div className="flex min-h-0 gap-3">
        {/* program monitor */}
        <div className="border border-ui-line bg-ui-panel flex min-w-0 flex-[3] flex-col rounded-md p-2">
          <div className="flex items-center gap-1.5 px-1 pb-1.5 text-[11px] text-ui-muted">
            <MonitorPlay className="h-3.5 w-3.5" /> Program: {seq.name}
            <span className="ml-auto font-mono text-ui-accent">{tc(seq.playheadTicks, seq.fps)}</span>
          </div>
          <div className="relative aspect-video w-full overflow-hidden rounded-sm border border-ui-line">
            <ProgramMonitor seq={seq} />
          </div>
        </div>
        {/* project panel */}
        <div className="border border-ui-line bg-ui-panel flex min-w-[180px] flex-[1.3] flex-col rounded-md p-2">
          <div className="flex items-center gap-1.5 px-1 pb-1.5 text-[11px] text-ui-muted">
            <FolderOpen className="h-3.5 w-3.5" /> Project
          </div>
          <div className="min-h-0 flex-1 space-y-0.5 overflow-y-auto">
            {sim.app.project.rootItem.allItems().map((pi) => {
              const selected = sim.projectSelection.includes(pi);
              return (
                <button
                  key={pi.nodeId}
                  type="button"
                  onClick={() => {
                    if (pi.type === 2) return;
                    sim.projectSelection = selected ? [] : [pi];
                    sim.bump();
                  }}
                  className={cn(
                    'flex w-full items-center gap-1.5 rounded-md px-1.5 py-1 text-left text-[11px]',
                    pi.type === 2 ? 'cursor-default font-semibold text-ui-muted' : selected ? 'bg-ui-accent text-white' : 'text-ui-dim hover:bg-ui-hover',
                  )}
                >
                  <span className={cn('h-2 w-2 shrink-0 rounded-sm', pi.type === 2 ? 'bg-ui-faint' : pi.adjustment ? 'border border-dashed border-ui-muted' : pi.media?.hasVideo ? 'bg-ui-dim' : 'bg-ui-muted')} />
                  <span className="truncate">{pi.name}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* timeline */}
      <div className="border border-ui-line bg-ui-panel flex min-h-0 flex-1 flex-col rounded-md p-2">
        <div className="flex">
          <div className="w-12 shrink-0" />
          <div ref={rulerRef} className="relative h-5 flex-1 cursor-ew-resize rounded bg-ui-field" onPointerDown={(e) => { (e.target as HTMLElement).setPointerCapture(e.pointerId); scrub(e); }} onPointerMove={(e) => e.buttons === 1 && scrub(e)}>
            {Array.from({ length: Math.ceil(span / TPS) }, (_, s) => (
              <span key={s} className="absolute top-0 h-full border-l border-ui-line pl-0.5 font-mono text-[9px] text-ui-faint" style={{ left: pct(s * TPS) }}>
                {s}s
              </span>
            ))}
          </div>
        </div>
        <div className="relative mt-1 min-h-0 flex-1 overflow-y-auto" onClick={() => { sim.clearSelection(); void refresh(); }}>
          {tracks.map(({ t, label }) => (
            <div key={t.id} className="flex h-8 items-center">
              <button
                type="button"
                title="Toggle track targeting"
                onClick={(e) => { e.stopPropagation(); t.setTargeted(!t.targeted); }}
                className={cn('mr-1 w-11 shrink-0 rounded-md py-0.5 text-center font-mono text-[10px] ring-1', t.targeted ? 'bg-ui-accent text-white ring-ui-accent' : 'text-ui-muted ring-ui-line')}
              >
                {label}
              </button>
              <div className="relative h-7 flex-1 rounded-md bg-ui-field">
                {t.items.map((it) => {
                  const fx = it.componentList.length - (t.type === 'video' ? 2 : 3);
                  const blend = t.type === 'video' ? num(it.component('AE.ADBE Opacity')?.param('Blend Mode')) : 0;
                  return (
                    <motion.button
                      key={it.nodeId}
                      layout
                      transition={ease.base}
                      type="button"
                      onClick={(e) => { e.stopPropagation(); select(it, e.shiftKey || e.metaKey || e.ctrlKey); }}
                      className={cn(
                        'absolute inset-y-0 flex items-center gap-1 overflow-hidden rounded-[5px] px-1.5 text-left text-[10px] ring-1',
                        it.projectItem.adjustment ? 'bg-[#262626] text-ui-muted ring-ui-line2' : t.type === 'video' ? 'bg-[#3A3A3A] text-ui-text ring-[#4A4A4A]' : 'bg-[#2C2C2C] text-ui-dim ring-[#3A3A3A]',
                        it.isSelected() && 'ring-2 ring-ui-accent',
                      )}
                      style={{ left: pct(it.startTicks), width: pct(it.endTicks - it.startTicks) }}
                    >
                      <span className="truncate">{it.name}</span>
                      {blend !== 0 && <span className="shrink-0 rounded bg-black/40 px-1 text-[9px]">{blendLabel(blend)}</span>}
                      {fx > 0 && <span className="ml-auto shrink-0 rounded bg-black/30 px-1 text-[9px]">fx {fx}</span>}
                    </motion.button>
                  );
                })}
                {t.transitionList.map((tr, i) => (
                  <span key={i} title={`${tr.name}`} className="absolute inset-y-1 rounded-sm bg-[linear-gradient(90deg,transparent,rgba(255,255,255,0.35),transparent)]" style={{ left: `calc(${pct(tr.atTicks - tr.durationTicks / 2)})`, width: pct(tr.durationTicks) }} />
                ))}
              </div>
            </div>
          ))}
          <div className="pointer-events-none absolute inset-y-0 left-12 right-0">
            <motion.div className="absolute inset-y-0 w-px bg-ui-accent" animate={{ left: pct(seq.playheadTicks) }} transition={ease.fast} />
          </div>
        </div>
        <div className="mt-1.5 flex min-h-[18px] items-center gap-3 overflow-hidden border-t hairline pt-1.5 font-mono text-[10px] text-ui-muted">
          {recent.length === 0 ? <span>Click clips to select (Shift = add) · click the ruler to move the playhead · click a Project item to select it</span> : recent.map((l, i) => <span key={i} className="truncate">{l}</span>)}
        </div>
      </div>
    </div>
  );
}
