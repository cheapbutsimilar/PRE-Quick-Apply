import { CSInterface, SystemPath } from './csinterface';
import { HostError, type HostAdapter, type HostCommand } from './types';

export const PALETTE_EXTENSION_ID = 'com.prequickapply.panel.palette';
export const MAIN_EXTENSION_ID = 'com.prequickapply.panel.main';

/** Turn any string into a safe ExtendScript (ES3) string literal. */
export function jsxString(s: string): string {
  return JSON.stringify(s).replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
}

interface Envelope<T> {
  ok: boolean;
  data?: T;
  error?: string;
  code?: string;
}

const MAC_KEYS = [126, 125, 36, 76, 53, 48, 116, 121]; // up, down, return, enter, esc, tab, pgup, pgdn
const WIN_KEYS = [38, 40, 13, 27, 9, 33, 34];

export function createCepAdapter(): HostAdapter {
  const cs = new CSInterface();
  const extensionId = cs.getExtensionID();
  const env = cs.getHostEnvironment();
  const isPalette = extensionId === PALETTE_EXTENSION_ID;
  let loaded = false;

  try {
    const mac = navigator.platform.toLowerCase().includes('mac');
    const codes = mac ? MAC_KEYS : WIN_KEYS;
    const keys = codes.flatMap((keyCode) => [{ keyCode }, { keyCode, shiftKey: true }, { keyCode, altKey: true }]);
    cs.registerKeyEventsInterest(keys);
  } catch {
    /* optional */
  }

  async function ensureHostLoaded(): Promise<void> {
    if (loaded) return;
    const probe = await cs.evalScript('typeof PQA !== "undefined" && typeof PQA.dispatch === "function"');
    if (probe !== 'true') {
      // ScriptPath failed to load (or another panel clobbered the engine) — load it explicitly.
      const path = `${cs.getSystemPath(SystemPath.EXTENSION)}/jsx/host.jsx`;
      await cs.evalScript(`$.evalFile(${jsxString(path)})`);
    }
    loaded = true;
  }

  return {
    kind: 'cep',
    label: env ? `Premiere ${env.appVersion}` : 'Premiere',
    isPalette,
    async call<T>(command: HostCommand, payload: unknown = {}): Promise<T> {
      await ensureHostLoaded();
      const script = `PQA.dispatch(${jsxString(command)}, ${jsxString(JSON.stringify(payload ?? {}))})`;
      const raw = await cs.evalScript(script);
      if (!raw || raw === 'EvalScript error.' || raw === 'undefined') {
        loaded = false;
        throw new HostError('HOST_ERROR', 'ExtendScript error — jsx/host.jsx did not respond. Reload the panel.');
      }
      let env: Envelope<T>;
      try {
        env = JSON.parse(raw) as Envelope<T>;
      } catch {
        throw new HostError('BAD_RESPONSE', `Unexpected host response: ${raw.slice(0, 120)}`);
      }
      if (!env.ok) throw new HostError(env.code ?? 'HOST_ERROR', env.error ?? 'Unknown host error');
      return env.data as T;
    },
    openPalette: () => cs.requestOpenExtension(PALETTE_EXTENSION_ID),
    openPanel: () => cs.requestOpenExtension(MAIN_EXTENSION_ID),
    close: () => cs.closeExtension(),
  };
}
