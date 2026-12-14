import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { NavigationProvider, useExecutor, useLibrary, type Tab } from './app/actions';
import { useHost } from './app/HostProvider';
import { MockPremiere } from './components/dev/MockPremiere';
import { CommandPalette } from './components/palette/CommandPalette';
import { Header } from './components/layout/Header';
import { TabBar } from './components/layout/TabBar';
import { PresetSlots } from './components/presets/PresetSlots';
import { SettingsPanel } from './components/settings/SettingsPanel';
import { Toaster } from './components/ui/Toaster';
import { spring } from './components/ui/motion';
import { DiffChecker } from './components/vfx/DiffChecker';
import { useStore } from './lib/store/createStore';
import { settingsStore } from './lib/store/stores';


const TAB_KEYS: Record<string, Tab> = { Digit1: 'search', Digit2: 'vfx', Digit3: 'presets', Digit4: 'settings' };

function useGlobalShortcuts(opts: { setTab: (t: Tab) => void; toggleModal: () => void; enabled: boolean }) {
  const { runCommand } = useExecutor();
  const { applySlot } = useLibrary();
  const { setTab, toggleModal, enabled } = opts;
  useEffect(() => {
    if (!enabled) return;
    const onKey = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;
      if (mod && !e.altKey && e.code === 'KeyK') {
        e.preventDefault();
        toggleModal();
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
  }, [enabled, setTab, toggleModal, runCommand, applySlot]);
}

function PanelApp() {
  const [tab, setTab] = useState<Tab>('search');
  const [modal, setModal] = useState(false);
  const [focusSignal, setFocusSignal] = useState(0);

  const toggleModal = useCallback(() => {
    if (tab === 'search') setFocusSignal((n) => n + 1);
    else setModal((m) => !m);
  }, [tab]);

  const nav = useMemo(() => ({ setTab, openPalette: () => setModal(true) }), []);

  useEffect(() => {
    const open = () => setModal(true);
    window.addEventListener('pqa:open-palette', open);
    return () => window.removeEventListener('pqa:open-palette', open);
  }, []);

  return (
    <NavigationProvider value={nav}>
      <ShortcutHost setTab={setTab} toggleModal={toggleModal} enabled={!modal} />
      <div className="relative flex h-full min-h-0 flex-col">
        <Header />
        <TabBar tab={tab} onChange={setTab} />
        <main className="relative min-h-0 flex-1 overflow-y-auto overflow-x-hidden pt-1">
          <AnimatePresence mode="wait" initial={false}>
            {tab === 'search' && (
              <motion.div key="search" className="flex h-full min-h-0 flex-col" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.12 }}>
                <CommandPalette variant="docked" focusSignal={focusSignal} />
              </motion.div>
            )}
            {tab === 'vfx' && <DiffChecker key="vfx" />}
            {tab === 'presets' && <PresetSlots key="presets" />}
            {tab === 'settings' && <SettingsPanel key="settings" />}
          </AnimatePresence>
        </main>

        <AnimatePresence>
          {modal && (
            <motion.div className="absolute inset-0 z-40 flex items-start justify-center p-3 pt-[9vh]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.16 }}>
              <div className="absolute inset-0 bg-black/45 backdrop-blur-[6px]" onClick={() => setModal(false)} />
              <motion.div
                role="dialog"
                aria-modal="true"
                aria-label="Quick apply"
                initial={{ opacity: 0, scale: 0.94, y: -12, filter: 'blur(8px)' }}
                animate={{ opacity: 1, scale: 1, y: 0, filter: 'blur(0px)' }}
                exit={{ opacity: 0, scale: 0.96, y: -8, filter: 'blur(6px)' }}
                transition={spring.snappy}
                className="glass-strong relative flex h-[min(520px,82vh)] w-full max-w-[560px] flex-col overflow-hidden rounded-[18px]"
              >
                <CommandPalette variant="modal" onClose={() => setModal(false)} />
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </NavigationProvider>
  );
}

function ShortcutHost(props: { setTab: (t: Tab) => void; toggleModal: () => void; enabled: boolean }) {
  useGlobalShortcuts(props);
  return null;
}

/** Floating Quick-Apply window (CEP "Modeless" extension, or ?palette in the browser). */
function PaletteWindow() {
  const nav = useMemo(() => ({ setTab: () => undefined, openPalette: () => undefined }), []);
  return (
    <NavigationProvider value={nav}>
      <div className="glass-strong flex h-full flex-col overflow-hidden">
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
      <div className="flex h-8 shrink-0 items-center gap-2 whitespace-nowrap border-b hairline px-3 text-[11px] text-ink-400">
        <span className="rounded bg-amber/15 px-1.5 py-[1px] font-semibold uppercase tracking-wide text-amber">Dev</span>
        <span className="truncate">Browser mode · mocked Premiere DOM / ExtendScript</span>
        <button type="button" onClick={() => setShowMock((s) => !s)} className="ml-auto hidden rounded px-2 py-0.5 text-ink-300 ring-1 ring-white/[0.08] hover:text-white md:block">
          {showMock ? 'Hide' : 'Show'} mock Premiere
        </button>
      </div>
      <div className="flex min-h-0 flex-1">
        <div className="relative flex h-full w-full min-w-0 flex-col border-r hairline md:w-[420px] md:max-w-[420px] md:shrink-0">{children}</div>
        {showMock && (
          <div className="hidden min-w-0 flex-1 md:block">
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
      <div className="app-backdrop" />
      <div className="relative h-full">{host.kind === 'mock' && !host.isPalette ? <DevShell>{content}</DevShell> : content}</div>
      <Toaster />
    </MotionConfig>
  );
}
