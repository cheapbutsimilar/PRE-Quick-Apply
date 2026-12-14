import { createCepAdapter } from './cepAdapter';
import { isCEP } from './csinterface';
import { createMockAdapter } from './mockAdapter';
import type { HostAdapter } from './types';
import { createUxpAdapter, getUxpModule } from './uxpAdapter';

export * from './types';

/** Pick the right bridge at runtime: CEP (ExtendScript) → UXP → browser mock. */
export function createHost(): HostAdapter {
  if (isCEP()) return createCepAdapter();
  const ppro = getUxpModule();
  if (ppro) return createUxpAdapter(ppro);
  const palette = new URLSearchParams(window.location.search).has('palette');
  return createMockAdapter({ palette });
}
