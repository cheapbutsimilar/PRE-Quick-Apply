import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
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
import { useStore } from './lib/store/createStore';
import { settingsStore } from './lib/store/stores';

const TAB_KEYS: Record<string, Tab> = { Digit1: 'search', Digit2: 'vfx', Digit3: 'presets', Digit4: 'settings' };

function GlobalShortcuts({ setTab, toggleQuick, enabled }: { setTab: (t: Tab) => void; toggleQuick: () => void; enabled: boolean }) {
  const { runCommand } = useExecutor();
  const { applySlot } = useLibrary();
  useEffect(() => {
    if (!enabled) return;
    const onKey = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;
      if (mod && !e.altKey && e.code === 'KeyK') {
        e.preventDefault();
        toggleQuick();
        return;
      }
      if (mod && !e.altKey && TAB_KEYS[e.code]) {
        e.preventDefault();
        setTab(TAB_KEYS[e.code]);
        return;
      }
      if (e.altKey && !mod) {
        const digit = /^Digit([1-9])$/.exec(e.code);
        if (digit) {
          e.preventDefault();
          void applySlot(Number(digit[1]) - 1);
          return;
        }
        const map: Record<string, Parameters<typeof runCommand>[0]> = { KeyD: 'diff.run', KeyB: 'diff.toggleBlend', KeyH: 'diff.contrast', KeyR: 'diff.restore' };
        if (map[e.code]) {
          e.preventDefault();
          void runCommand(map[e.code]);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [enabled, setTab, toggleQuick, runCommand, applySlot]);
  return null;
}

function PanelApp() {
  const [tab, setTab] = useState<Tab>('search');
  const [quick, setQuick] = useState(false);
  const [focusSignal, setFocusSignal] = useState(0);
  const updater = useUpdater();
  useAutoUpdateCheck(updater.check);

  const toggleQuick = useCallback(() => {
    if (tab === 'search') setFocusSignal((n) => n + 1);
    else setQuick((q) => !q);
  }, [tab]);

  const nav = useMemo(() => ({ setTab, openPalette: () => setQuick(true) }), []);

  useEffect(() => {
    const open = () => setQuick(true);
    window.addEventListener('pqa:open-palette', open);
    return () => window.removeEventListener('pqa:open-palette', open);
  }, []);

  return (
    <NavigationProvider value={nav}>
      <GlobalShortcuts setTab={setTab} toggleQuick={toggleQuick} enabled={!quick} />
      {quick ? (
        // Quick Apply mode: just the palette — no header, tabs or status.
        <motion.div role="dialog" aria-modal="true" aria-label="Quick apply" className="h-full" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={ease.fast}>
          <CommandPalette
            variant="modal"
            onClose={() => setQuick(false)}
            onOpenSettings={() => {
              setQuick(false);
              setTab('settings');
            }}
          />
        </motion.div>
      ) : (
        <div className="flex h-full min-h-0 flex-col bg-ui-bg">
          <Header />
          <TabBar tab={tab} onChange={setTab} />
          <UpdateBanner updater={updater} />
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

/** Floating Quick-Apply window (CEP "Modeless" extension, or ?palette in the browser). */
function PaletteWindow() {
  const nav = useMemo(() => ({ setTab: () => undefined, openPalette: () => undefined }), []);
  return (
    <NavigationProvider value={nav}>
      <div className="h-full border border-ui-line">
        <CommandPalette variant="window" />
      </div>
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
  const content = host.isPalette ? <PaletteWindow /> : <PanelApp />;
  return (
    <MotionConfig reducedMotion={settings.reduceMotion ? 'always' : 'user'}>
      <div className="relative h-full">{host.kind === 'mock' && !host.isPalette ? <DevShell>{content}</DevShell> : content}</div>
      <Toaster />
    </MotionConfig>
  );
}
