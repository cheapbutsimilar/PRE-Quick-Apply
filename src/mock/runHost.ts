import { Time, type PremiereSim } from './premiereDom';

export interface HostModule {
  version: string;
  dispatch: (command: string, payload: string) => string;
}

/**
 * Evaluate the real ExtendScript source (jsx/host.jsx) against a simulated
 * Premiere DOM. The source is ES3, so it runs unchanged in V8.
 */
export function loadHostScript(source: string, sim: PremiereSim): HostModule {
  // eslint-disable-next-line @typescript-eslint/no-implied-eval
  const factory = new Function('app', 'qe', '$', 'Time', `${source}\n;return PQA;`) as (
    app: unknown,
    qe: unknown,
    $: unknown,
    time: typeof Time,
  ) => HostModule;
  return factory(sim.app, sim.qe, sim.$, Time);
}
