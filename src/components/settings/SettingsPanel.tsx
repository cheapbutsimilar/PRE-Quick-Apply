import { motion } from 'framer-motion';
import { RefreshCw, RotateCcw } from 'lucide-react';
import type { ReactNode } from 'react';
import { useLibrary } from '../../app/actions';
import { useHost } from '../../app/HostProvider';
import { useStore } from '../../lib/store/createStore';
import { DEFAULT_SETTINGS, installedStore, settingsStore, updateSettings } from '../../lib/store/stores';
import { Button } from '../ui/Button';
import { fadeUp, spring } from '../ui/motion';
import { Segmented } from '../ui/Segmented';
import { Switch } from '../ui/Switch';
import { blendLabel } from '../../lib/blendModes';

function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="flex items-center gap-3 py-2.5">
      <div className="min-w-0 flex-1">
        <div className="text-[12.5px] text-ink-100">{label}</div>
        {hint && <div className="text-[11px] leading-snug text-ink-400">{hint}</div>}
      </div>
      {children}
    </label>
  );
}

function NumberInput({ value, onChange, min, max, label }: { value: number; onChange: (v: number) => void; min: number; max: number; label: string }) {
  return (
    <input
      type="number"
      aria-label={label}
      value={value}
      min={min}
      max={max}
      onChange={(e) => {
        const n = Number(e.target.value);
        if (Number.isFinite(n)) onChange(Math.max(min, Math.min(max, Math.round(n))));
      }}
      className="h-7 w-16 rounded-[8px] bg-black/30 px-2 text-right font-mono text-[12px] text-white outline-none ring-1 ring-white/[0.08] focus:ring-accent/50"
    />
  );
}

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="glass rounded-[16px] px-3.5 py-1">
      <h3 className="pb-0.5 pt-2.5 text-[10.5px] font-semibold uppercase tracking-[0.08em] text-ink-400">{title}</h3>
      <div className="divide-y divide-white/[0.05]">{children}</div>
    </section>
  );
}

export function SettingsPanel() {
  const s = useStore(settingsStore);
  const installed = useStore(installedStore);
  const { host, busy } = useHost();
  const { syncInstalled } = useLibrary();

  return (
    <motion.div {...fadeUp} transition={spring.smooth} className="flex flex-col gap-3 p-3">
      <Card title="Quick apply">
        <Field label="Fallback to playhead" hint="Nothing selected → use the clip under the playhead on targeted tracks">
          <Switch label="Fallback to playhead" checked={s.fallbackPlayhead} onChange={(v) => updateSettings({ fallbackPlayhead: v })} />
        </Field>
        <Field label="Transition placement" hint="Enter uses this · Alt+Enter = start · Shift+Enter = both">
          <Segmented
            size="sm"
            ariaLabel="Transition placement"
            value={s.transitionPlacement}
            onChange={(v) => updateSettings({ transitionPlacement: v })}
            options={[
              { value: 'start', label: 'Start' },
              { value: 'end', label: 'End' },
              { value: 'both', label: 'Both' },
            ]}
          />
        </Field>
        <Field label="Transition duration" hint="Frames">
          <NumberInput label="Transition duration in frames" value={s.transitionFrames} min={1} max={600} onChange={(v) => updateSettings({ transitionFrames: v })} />
        </Field>
        <Field label="Close palette window after apply" hint="Floating palette behaves like Excalibur / Raycast">
          <Switch label="Close palette after apply" checked={s.closePaletteOnApply} onChange={(v) => updateSettings({ closePaletteOnApply: v })} />
        </Field>
      </Card>

      <Card title="Library">
        <Field
          label="Sync installed effects"
          hint={installed ? `Last sync ${new Date(installed.syncedAt).toLocaleString()} · adds third-party & localized names` : 'Pull effect lists from Premiere — adds third-party & localized names'}
        >
          <Button size="sm" loading={busy === 'sync'} onClick={() => void syncInstalled()} icon={<RefreshCw className="h-3 w-3" />}>
            Sync
          </Button>
        </Field>
        <Field label="Show unverified built-ins" hint="Items Premiere did not report (older builds / localized UI)">
          <Switch label="Show unverified built-ins" checked={s.showUnverified} onChange={(v) => updateSettings({ showUnverified: v })} />
        </Field>
      </Card>

      <Card title="VFX difference checker">
        <Field label="Difference blend value" hint={`Opacity ▸ Blend Mode enum index (${blendLabel(s.blendDifference)}) — calibrate if your build differs`}>
          <NumberInput label="Difference blend value" value={s.blendDifference} min={0} max={40} onChange={(v) => updateSettings({ blendDifference: v })} />
        </Field>
        <Field label="Normal blend value">
          <NumberInput label="Normal blend value" value={s.blendNormal} min={0} max={40} onChange={(v) => updateSettings({ blendNormal: v })} />
        </Field>
        <Field label="Adjustment layer item" hint="Project item used for high-contrast inspection (blank = first Adjustment Layer found)">
          <input
            aria-label="Adjustment layer item name"
            value={s.adjustmentName}
            placeholder="Adjustment Layer"
            onChange={(e) => updateSettings({ adjustmentName: e.target.value })}
            className="h-7 w-36 rounded-[8px] bg-black/30 px-2 text-[12px] text-white outline-none ring-1 ring-white/[0.08] placeholder:text-ink-500 focus:ring-accent/50"
          />
        </Field>
      </Card>

      <Card title="Interface">
        <Field label="Reduce motion" hint="Disable spring animations">
          <Switch label="Reduce motion" checked={s.reduceMotion} onChange={(v) => updateSettings({ reduceMotion: v })} />
        </Field>
        <Field label="Reset settings">
          <Button size="sm" variant="ghost" onClick={() => settingsStore.set(DEFAULT_SETTINGS)} icon={<RotateCcw className="h-3 w-3" />}>
            Defaults
          </Button>
        </Field>
      </Card>

      <p className="px-1 pb-1 text-[10.5px] text-ink-500">
        PRE Quick Apply v{__PQA_VERSION__} · bridge: {host.kind.toUpperCase()} · {host.label}
      </p>
    </motion.div>
  );
}
