import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import { useCallback, useEffect, useLayoutEffect, useMemo, useState, type ReactNode } from 'react';
import { NavigationProvider, useExecutor, useLibrary, type Tab } from './app/actions';
import { useHost } from './app/HostProvider';
import { useAutoUpdateCheck, useUpdater } from './app/useUpdater';
import { MockPremiere } from './components/dev/MockPremiere';
import { Header } from './components/layout/Header';
import { TabBar } from './components/layout/TabBar';
import { CommandPalette } from './components/palette/CommandPalette';
import { PresetSlots } from './components/presets/PresetSlots';
import { SettingsPanel } from './components/settings/SettingsPanel';
import { ease } from './components/ui/motion';
import { Toaster } from './components/ui/Toaster';
import { UpdateBanner } from './components/update/UpdateBanner';
import { DiffChecker } from './components/vfx/DiffChecker';
import { chordFor, shortcutRows } from './lib/shortcuts';
import { flushSync } from 'react-dom';
import { isWindowsCEP, RESET_PALETTE } from './lib/host/windowsHotkey';
import { useStore } from './lib/store/createStore';
import { settingsStore } from './lib/store/stores';

const TAB_KEYS: Record<string, Tab> = { Digit1: 'search', Digit2: 'vfx', Digit3: 'presets', Digit4: 'settings' };

function GlobalShortcuts({ setTab, toggleQuick, quick }: { setTab: (t: Tab) => void; toggleQuick: () => void; quick: boolean }) {
  const { host, busy } = useHost();
  const { runCommand } = useExecutor();
  const { applySlot } = useLibrary();
  const { shortcuts } = useStore(settingsStore);

  useEffect(() => host.registerShortcuts?.(shortcuts), [host, shortcuts]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || e.keyCode === 229) return;
      if (host.isPalette && e.key === 'Escape' && !e.repeat && !(e.target instanceof Element && e.target.closest('input, textarea, select, [contenteditable]'))) {
        e.preventDefault();
        toggleQuick();
        return;
      }
      const chord = chordFor(e);
      if (!chord) return;
      const target = e.target instanceof Element ? e.target : null;
      const search = target?.matches('[data-pqa-search]');
      if (!search && target?.closest('input, textarea, select, [contenteditable], [role="textbox"]')) return;
      const action = shortcutRows.find(({ id }) => shortcuts[id] === chord)?.id;
      const toggle = chord === 'Ctrl+K' || action === 'palette.open';
      // Allow uppercase text while entering a query. The empty search doubles as the launcher.
      if (search && /^Shift\+(?:[A-Z0-9]|Space)$/.test(chord) && (target as HTMLInputElement).value) return;
      const tab = /^Ctrl\+[1-4]$/.test(chord) && TAB_KEYS[e.code];
      if (!toggle && ((quick && !host.isPalette) || (!tab && !action))) return;
      e.preventDefault();
      if (e.repeat) return;
      if (toggle) toggleQuick();
      else if (tab) setTab(tab);
      else if (action && !busy) {
        if (action.startsWith('preset.')) void applySlot(Number(action.slice(7)));
        else void runCommand(action as Parameters<typeof runCommand>[0]);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [host, quick, setTab, toggleQuick, runCommand, applySlot, shortcuts, busy]);
  return null;
}

function PanelApp() {
  const { host } = useHost();
  const [tab, setTab] = useState<Tab>('search');
  const [quick, setQuick] = useState(host.isPalette || host.kind === 'uxp');
  const [focusSignal, setFocusSignal] = useState(0);
  const updater = useUpdater();
  const automatic = useStore(settingsStore).autoInstallUpdates && isWindowsCEP() && updater.source.mode === 'inline';
  useAutoUpdateCheck(updater.check, !automatic);

  const showTab = useCallback((next: Tab) => {
    setTab(next);
    setQuick(host.isPalette && next === 'search');
  }, [host]);
  const toggleQuick = useCallback(() => {
    if (host.isPalette && quick) host.close?.();
    else setQuick((q) => !q);
  }, [host, quick]);
  const nav = useMemo(() => ({ setTab: showTab, openPalette: () => setQuick(true) }), [showTab]);

  useLayoutEffect(() => {
    host.resizeWindow?.(quick);
  }, [host, quick]);

  // Only the Windows launcher emits this event. Commit before Chromium paints,
  // even when the previous view was Settings or the window is still hidden.
  useLayoutEffect(() => {
    if (host.kind !== 'cep' || !host.isPalette) return;
    const reset = () => {
      flushSync(() => {
        showTab('search');
        setFocusSignal((n) => n + 1);
      });
    };
    window.addEventListener(RESET_PALETTE, reset);
    return () => window.removeEventListener(RESET_PALETTE, reset);
  }, [host, showTab]);

  // The host can reactivate an existing tools view without forwarding the chord.
  // On keyboard re-entry restore search. Let a pointer activation finish its click.
  useEffect(() => {
    if (host.kind === 'mock' || (host.isPalette && quick)) return;
    let timer: number;
    let pointerDown = false;
    const cancel = () => window.clearTimeout(timer);
    const startClick = () => { pointerDown = true; cancel(); };
    const finishClick = () => { pointerDown = false; };
    const activate = () => {
      cancel();
      if (pointerDown || document.hidden) return;
      timer = window.setTimeout(() => {
        if (tab !== 'search') setQuick(true);
        setFocusSignal((n) => n + 1);
      }, 0);
    };
    window.addEventListener('focus', activate);
    document.addEventListener('visibilitychange', activate);
    window.addEventListener('pointerdown', startClick, true);
    window.addEventListener('pointerup', finishClick, true);
    window.addEventListener('pointercancel', finishClick, true);
    window.addEventListener('blur', cancel);
    return () => {
      cancel();
      window.removeEventListener('focus', activate);
      document.removeEventListener('visibilitychange', activate);
      window.removeEventListener('pointerdown', startClick, true);
      window.removeEventListener('pointerup', finishClick, true);
      window.removeEventListener('pointercancel', finishClick, true);
      window.removeEventListener('blur', cancel);
    };
  }, [host, tab, quick]);

  return (
    <NavigationProvider value={nav}>
      <GlobalShortcuts setTab={showTab} toggleQuick={toggleQuick} quick={quick} />
      {quick ? (
        <div role="dialog" aria-modal={!host.isPalette} aria-label="Quick apply" className="h-full">
          <CommandPalette
            variant={host.isPalette ? 'window' : 'modal'}
            focusSignal={focusSignal}
            onClose={host.isPalette ? host.close : () => setQuick(false)}
            onOpenSettings={() => showTab('settings')}
          />
        </div>
      ) : (
        <div className="flex h-full min-h-0 flex-col bg-ui-bg">
          <Header />
          <TabBar tab={tab} onChange={showTab} />
          {!automatic && <UpdateBanner updater={updater} />}
          <main className="relative min-h-0 flex-1 overflow-y-auto overflow-x-hidden">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={tab}
                className={tab === 'search' ? 'flex h-full min-h-0 flex-col' : undefined}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={ease.fast}
              >
                {tab === 'search' && <CommandPalette variant="docked" focusSignal={focusSignal} />}
                {tab === 'vfx' && <DiffChecker />}
                {tab === 'presets' && <PresetSlots />}
                {tab === 'settings' && <SettingsPanel />}
              </motion.div>
            </AnimatePresence>
          </main>
        </div>
      )}
    </NavigationProvider>
  );
}

/** Browser dev mode: the panel framed like a docked Premiere panel next to a simulated Premiere. */
function DevShell({ children }: { children: ReactNode }) {
  const [showMock, setShowMock] = useState(true);
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex h-6 shrink-0 items-center gap-2 whitespace-nowrap border-b border-ui-line bg-ui-panel px-2.5 text-[11px] text-ui-muted">
        <span className="font-semibold text-ui-dim">DEV</span>
        <span className="truncate">Browser mode · mocked Premiere DOM / ExtendScript · ?palette for the floating window</span>
        <button type="button" onClick={() => setShowMock((s) => !s)} className="ml-auto hidden hover:text-ui-text md:block">
          {showMock ? 'Hide' : 'Show'} mock Premiere
        </button>
      </div>
      <div className="flex min-h-0 flex-1">
        <div className="relative flex h-full w-full min-w-0 flex-col border-r border-ui-line md:w-[420px] md:max-w-[420px] md:shrink-0">{children}</div>
        {showMock && (
          <div className="hidden min-w-0 flex-1 bg-ui-bg md:block">
            <MockPremiere />
          </div>
        )}
      </div>
    </div>
  );
}

export default function App() {
  const { host } = useHost();
  const settings = useStore(settingsStore);
  const content = <PanelApp />;
  return (
    <MotionConfig reducedMotion={settings.reduceMotion ? 'always' : 'user'}>
      <div className="relative h-full">{host.kind === 'mock' && !host.isPalette ? <DevShell>{content}</DevShell> : content}</div>
      <Toaster />
    </MotionConfig>
  );
}
