import { ArrowUpCircle, RefreshCw, RotateCcw } from 'lucide-react';
import type { ReactNode } from 'react';
import { useLibrary } from '../../app/actions';
import { useHost } from '../../app/HostProvider';
import { useUpdater } from '../../app/useUpdater';
import { backgroundStatus } from '../../lib/update/background';
import { isWindowsCEP } from '../../lib/host/windowsHotkey';
import { blendLabel } from '../../lib/blendModes';
import { useStore } from '../../lib/store/createStore';
import { DEFAULT_SETTINGS, installedStore, settingsStore, updateSettings } from '../../lib/store/stores';
import { ShortcutHelp } from '../palette/ShortcutHelp';
import { Button } from '../ui/Button';
import { Segmented } from '../ui/Segmented';
import { ShortcutSettings } from './ShortcutSettings';
import { Switch } from '../ui/Switch';

function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="flex items-center gap-3 border-t border-ui-line py-2 first:border-t-0">
      <div className="min-w-0 flex-1">
        <div className="text-[12px] text-ui-text">{label}</div>
        {hint && <div className="text-[11px] text-ui-muted">{hint}</div>}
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
      className="h-6 w-14 rounded-md border border-ui-line2 bg-ui-field px-1.5 text-right font-mono text-[11.5px] text-ui-text outline-none focus:border-ui-accent"
    />
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h3 className="section-label mb-1 px-0.5">{title}</h3>
      <div className="rounded-md border border-ui-line bg-ui-panel px-2.5">{children}</div>
    </section>
  );
}

function ago(ts: number, now = Date.now()): string {
  const m = Math.round((now - ts) / 60_000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  return h < 48 ? `${h} h ago` : new Date(ts).toLocaleDateString();
}

function UpdatesGroup() {
  const s = useStore(settingsStore);
  const u = useUpdater();
  const automatic = useStore(backgroundStatus);
  const background = isWindowsCEP() && u.source.mode === 'inline' && s.autoInstallUpdates;
  const { state, run, available } = u;
  const checking = run.phase === 'checking';
  const installing = run.phase === 'downloading' || run.phase === 'installing';
  const status = available
    ? `v${available.version} available`
    : state.error
      ? `Check failed · ${state.error}`
      : state.latest
        ? `Up to date${state.lastCheckedAt ? ` · checked ${ago(state.lastCheckedAt)}` : ''}`
        : 'Not checked yet';

  return (
    <Group title="Updates">
      <Field label={`Version ${u.current}`} hint={background ? automatic : status}>
        <Button size="sm" loading={checking} disabled={installing || run.phase === 'installed'} onClick={() => void u.check(true)} icon={<RefreshCw className="h-3 w-3" strokeWidth={1.75} />}>
          Check now
        </Button>
      </Field>
      {available && !background && (
        <Field
          label={`Update to v${available.version}`}
          hint={u.source.mode === 'inline' ? 'Downloads and installs silently, then reload the panel' : u.source.mode === 'simulated' ? 'Browser mock mode — simulated, nothing is installed' : 'Opens the download page'}
        >
          <Button size="sm" variant="primary" loading={installing} disabled={checking || run.phase === 'installed'} onClick={() => void u.install(available)} icon={<ArrowUpCircle className="h-3 w-3" strokeWidth={1.75} />}>
            {run.phase === 'installed' ? 'Installed' : u.source.mode === 'external' ? 'Download' : 'Update'}
          </Button>
        </Field>
      )}
      <Field label="Check for updates automatically" hint="On startup, at most every 12 hours (GitHub Releases)">
        <Switch label="Check for updates automatically" checked={s.autoCheckUpdates} onChange={(v) => updateSettings(v ? { autoCheckUpdates: true } : { autoCheckUpdates: false, autoInstallUpdates: false })} />
      </Field>
      {isWindowsCEP() && u.source.mode === 'inline' && (
        <Field label="Install updates automatically" hint="Install verified stable releases in the background. Restart Premiere to finish.">
          <Switch label="Install updates automatically" checked={s.autoInstallUpdates} disabled={!s.autoCheckUpdates || installing}
            onChange={(autoInstallUpdates) => updateSettings({ autoInstallUpdates })} />
        </Field>
      )}
    </Group>
  );
}

export function SettingsPanel() {
  const s = useStore(settingsStore);
  const installed = useStore(installedStore);
  const { host, busy } = useHost();
  const { syncInstalled } = useLibrary();

  return (
    <div className="flex flex-col gap-3 p-2.5">
      <Group title="Quick apply">
        <Field label="Fallback to playhead" hint="Nothing selected → clip under the playhead on targeted tracks">
          <Switch label="Fallback to playhead" checked={s.fallbackPlayhead} onChange={(v) => updateSettings({ fallbackPlayhead: v })} />
        </Field>
        <Field label="Transition placement" hint="Enter uses this · Alt+Enter start · Shift+Enter both">
          <Segmented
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
        <Field label="Close palette after apply" hint="Dismiss Quick Apply after applying an effect or preset">
          <Switch label="Close palette after apply" checked={s.closePaletteOnApply} onChange={(v) => updateSettings({ closePaletteOnApply: v })} />
        </Field>
      </Group>

      <Group title="Shortcut Settings">
        <ShortcutHelp className="py-2.5" />
        <ShortcutSettings />
      </Group>

      <Group title="Library">
        <Field label="Sync installed effects" hint={installed ? `Last sync ${new Date(installed.syncedAt).toLocaleString()} · adds third-party & localized names` : 'Pull effect lists from Premiere — adds third-party & localized names'}>
          <Button size="sm" loading={busy === 'sync'} onClick={() => void syncInstalled()} icon={<RefreshCw className="h-3 w-3" strokeWidth={1.75} />}>
            Sync
          </Button>
        </Field>
        <Field label="Show unverified built-ins" hint="Items Premiere did not report (older builds / localized UI)">
          <Switch label="Show unverified built-ins" checked={s.showUnverified} onChange={(v) => updateSettings({ showUnverified: v })} />
        </Field>
      </Group>

      <Group title="VFX difference checker">
        <Field label="Difference blend value" hint={`Opacity › Blend Mode enum index (${blendLabel(s.blendDifference)}) — calibrate if your build differs`}>
          <NumberInput label="Difference blend value" value={s.blendDifference} min={0} max={40} onChange={(v) => updateSettings({ blendDifference: v })} />
        </Field>
        <Field label="Normal blend value">
          <NumberInput label="Normal blend value" value={s.blendNormal} min={0} max={40} onChange={(v) => updateSettings({ blendNormal: v })} />
        </Field>
        <Field label="Adjustment layer item" hint="Used for high-contrast inspection (blank = first Adjustment Layer found)">
          <input
            aria-label="Adjustment layer item name"
            value={s.adjustmentName}
            placeholder="Adjustment Layer"
            onChange={(e) => updateSettings({ adjustmentName: e.target.value })}
            className="h-6 w-32 rounded-md border border-ui-line2 bg-ui-field px-1.5 text-[11.5px] text-ui-text outline-none placeholder:text-ui-faint focus:border-ui-accent"
          />
        </Field>
      </Group>

      <UpdatesGroup />

      <Group title="Interface">
        <Field label="Reduce motion" hint="Disable UI transitions">
          <Switch label="Reduce motion" checked={s.reduceMotion} onChange={(v) => updateSettings({ reduceMotion: v })} />
        </Field>
        <Field label="Reset settings">
          <Button size="sm" variant="ghost" onClick={() => settingsStore.set(DEFAULT_SETTINGS)} icon={<RotateCcw className="h-3 w-3" strokeWidth={1.75} />}>
            Defaults
          </Button>
        </Field>
      </Group>

      <p className="px-0.5 text-[10.5px] text-ui-faint">
        PRE Quick Apply v{__PQA_VERSION__} · {host.kind.toUpperCase()} · {host.label}
      </p>
    </div>
  );
}
