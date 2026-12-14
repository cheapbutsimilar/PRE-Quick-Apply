import hostSource from '../../../jsx/host.jsx?raw';
import { createDemoProject, type DemoProject } from '../../mock/demoProject';
import { loadHostScript } from '../../mock/runHost';
import { HostError, type HostAdapter, type HostCommand } from './types';

let demo: DemoProject | null = null;

/** The simulated Premiere instance behind the mock adapter (used by the dev "Mock Premiere" view). */
export function getMockProject(): DemoProject {
  if (!demo) demo = createDemoProject();
  return demo;
}

export function resetMockProject(): DemoProject {
  demo = createDemoProject();
  return demo;
}

const hosts = new WeakMap<object, ReturnType<typeof loadHostScript>>();

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Browser dev mode: runs the *real* jsx/host.jsx against the simulated
 * Premiere DOM, with a little latency so loading states are visible.
 */
export function createMockAdapter(options: { latency?: number; palette?: boolean } = {}): HostAdapter {
  const latency = options.latency ?? 90;
  return {
    kind: 'mock',
    label: 'Mock Premiere',
    isPalette: !!options.palette,
    async call<T>(command: HostCommand, payload: unknown = {}): Promise<T> {
      const { sim } = getMockProject();
      let host = hosts.get(sim);
      if (!host) {
        host = loadHostScript(hostSource, sim);
        hosts.set(sim, host);
      }
      if (latency && command !== 'getContext') await sleep(latency + Math.random() * latency);
      const env = JSON.parse(host.dispatch(command, JSON.stringify(payload ?? {}))) as {
        ok: boolean;
        data?: T;
        error?: string;
        code?: string;
      };
      if (!env.ok) throw new HostError(env.code ?? 'HOST_ERROR', env.error ?? 'Unknown error');
      return env.data as T;
    },
    openPalette: () => {
      window.dispatchEvent(new CustomEvent('pqa:open-palette'));
    },
    openPanel: () => {
      window.location.href = window.location.pathname;
    },
    close: () => {
      window.dispatchEvent(new CustomEvent('pqa:close-palette'));
    },
  };
}
