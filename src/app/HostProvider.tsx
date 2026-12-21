import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { isWindowsCEP } from '../lib/host/windowsHotkey';
import { createHost, HostError, type HostAdapter, type HostCommand, type HostContext } from '../lib/host';

interface HostState {
  host: HostAdapter;
  context: HostContext | null;
  connected: boolean;
  /** Label of the command currently running (for spinners), or null. */
  busy: string | null;
  refresh: () => Promise<void>;
  /** Run a host command with busy tracking + automatic context refresh. Throws HostError. */
  call: <T>(command: HostCommand, payload?: unknown, busyLabel?: string) => Promise<T>;
}

const Ctx = createContext<HostState | null>(null);

const POLL_MS = 2500;

export function HostProvider({ children, host: injected }: { children: ReactNode; host?: HostAdapter }) {
  const host = useMemo(() => injected ?? createHost(), [injected]);
  const [context, setContext] = useState<HostContext | null>(null);
  const [connected, setConnected] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const inflight = useRef(0);

  const refresh = useCallback(async () => {
    try {
      const ctx = await host.call<HostContext>('getContext');
      setContext(ctx);
      setConnected(true);
    } catch {
      setConnected(false);
    }
  }, [host]);

  const call = useCallback(
    async <T,>(command: HostCommand, payload?: unknown, busyLabel?: string): Promise<T> => {
      inflight.current++;
      setBusy(busyLabel ?? command);
      try {
        return await host.call<T>(command, payload);
      } finally {
        inflight.current--;
        if (inflight.current === 0) setBusy(null);
        void refresh();
      }
    },
    [host, refresh],
  );

  useEffect(() => {
    const defer = host.kind === 'cep' && isWindowsCEP();
    let timer: number | undefined;
    const tick = () => {
      if (document.visibilityState === 'visible' && inflight.current === 0) void refresh();
    };
    const focus = () => {
      if (!defer) return tick();
      window.clearTimeout(timer);
      timer = window.setTimeout(tick, 100);
    };
    // Load ExtendScript during pre-warm, independently of search and paint.
    if (defer) timer = window.setTimeout(refresh, 100);
    else void refresh();
    const id = window.setInterval(tick, POLL_MS);
    window.addEventListener('focus', focus);
    return () => {
      window.clearInterval(id);
      window.clearTimeout(timer);
      window.removeEventListener('focus', focus);
    };
  }, [refresh, host]);

  const value = useMemo(() => ({ host, context, connected, busy, refresh, call }), [host, context, connected, busy, refresh, call]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useHost(): HostState {
  const v = useContext(Ctx);
  if (!v) throw new Error('useHost must be used inside <HostProvider>');
  return v;
}

const FRIENDLY: Record<string, string> = {
  NO_SEQUENCE: 'No active sequence',
  NO_TARGET: 'Nothing selected',
  NOT_FOUND: 'Effect not available',
  NO_DIFF: 'No difference check running',
  NO_ADJUSTMENT: 'Adjustment Layer needed',
  NO_VFX: 'VFX clip not found',
  NO_ORIGINAL: 'Original clip not found',
  EMPTY_PRESET: 'Empty preset slot',
  NO_EFFECTS: 'No effects to capture',
  UNSUPPORTED_IN_UXP: 'Not available in UXP yet',
};

export function describeError(e: unknown): { title: string; detail: string } {
  if (e instanceof HostError) return { title: FRIENDLY[e.code] ?? 'Premiere reported an error', detail: e.message };
  return { title: 'Something went wrong', detail: e instanceof Error ? e.message : String(e) };
}
