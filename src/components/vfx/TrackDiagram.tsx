import type { DiffSummary, SelectionInfo } from '../../lib/host';
import { cn } from '../ui/cn';

interface Lane {
  key: string;
  track: number;
  name: string;
  role: 'original' | 'vfx' | 'inspect' | 'selected';
  badge?: string;
  split?: number | null;
}

const ROLE_STYLE: Record<Lane['role'], string> = {
  original: 'border-ui-line2 bg-[#2A2A2A] text-ui-dim',
  vfx: 'border-ui-line2 bg-[#303030] text-ui-text shadow-[inset_2px_0_0_#2680EB]',
  inspect: 'border-dashed border-ui-line2 bg-[#222] text-ui-muted',
  selected: 'border-ui-line2 bg-[#2A2A2A] text-ui-text shadow-[inset_2px_0_0_#2680EB]',
};

/** Mini timeline: what the checker did (or will act on). */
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
    if (diff.contrast) lanes.push({ key: 'insp', track: diff.contrast.track, name: 'PQA Inspect', role: 'inspect', badge: `Gain ${diff.contrast.level}` });
  } else {
    lanes = selection
      .filter((s) => s.type === 'video')
      .slice(0, 3)
      .map((s, i) => ({ key: `sel-${i}-${s.name}`, track: s.track, name: s.name, role: 'selected' as const, badge: 'Selected' }));
  }
  const maxTrack = Math.max(2, ...lanes.map((l) => l.track));
  const tracks = Array.from({ length: maxTrack + 1 }, (_, i) => maxTrack - i);

  return (
    <div className="rounded-md border border-ui-line bg-ui-field px-1.5 py-1">
      {tracks.map((t) => {
        const lane = lanes.find((l) => l.track === t);
        return (
          <div key={t} className="flex h-[22px] items-center gap-1.5">
            <span className={cn('w-6 shrink-0 text-center font-mono text-[10px]', lane ? 'text-ui-dim' : 'text-ui-faint')}>V{t + 1}</span>
            <div className="relative h-[18px] flex-1 rounded-sm bg-[#1B1B1B]">
              {lane && (
                <div className={cn('absolute inset-0 flex items-center gap-2 overflow-hidden rounded-sm border px-1.5', ROLE_STYLE[lane.role])}>
                  <span className="truncate text-[11px]">{lane.name}</span>
                  {lane.badge && <span className="ml-auto shrink-0 text-[9.5px] uppercase tracking-wide text-ui-muted">{lane.badge}</span>}
                  {lane.split != null && (
                    <span
                      className="absolute inset-y-0 right-0 bg-[repeating-linear-gradient(135deg,rgba(0,0,0,0.45)_0_3px,transparent_3px_6px)]"
                      style={{ width: `${100 - lane.split}%` }}
                      title="Cropped (comparison view)"
                    />
                  )}
                </div>
              )}
            </div>
          </div>
        );
      })}
      {!diff && lanes.length === 0 && <div className="px-1 py-1 text-[11px] text-ui-muted">Select the VFX clip — or the V1 original plus the VFX footage in the Project panel.</div>}
    </div>
  );
}
