import { closePalette } from './windowsHotkey';
import { cepKeys } from './cepKeys';
import { CSInterface, SystemPath } from './csinterface';
import { HostError, type HostAdapter, type HostCommand } from './types';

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

export function createCepAdapter(): HostAdapter {
  const cs = new CSInterface();
  const env = cs.getHostEnvironment();
  let loaded = false;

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
    isPalette: true,
    close: () => closePalette(cs),
    resizeWindow(compact) {
      if (compact) cs.resizeContent(400, 194);
      else cs.resizeContent(420, 500);
    },
    registerShortcuts(bindings, capturing) {
      try {
        cs.registerKeyEventsInterest(cepKeys(bindings, capturing));
      } catch {
        // Older CEP runtimes still deliver ordinary DOM key events.
      }
    },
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
  };
}
