import { expect, it } from 'vitest';
import { createUxpAdapter } from '../src/lib/host/uxpAdapter';

it('UXP changes only the V2 selection, reads its real blend and returns usable action results', async () => {
  let blend = 4;
  const param = {
    displayName: '혼합 모드',
    getStartValue: () => ({ value: blend }),
    createKeyframe: (value: number) => ({ value }),
    createSetValueAction: ({ value }: { value: number }) => () => { blend = value; },
  };
  const opacity = {
    getMatchName: () => 'AE.ADBE Opacity',
    getParamCount: () => 2,
    getParam: (i: number) => i === 1 ? param : { displayName: '불투명도' },
  };
  const v2 = {
    getTrackIndex: () => 1,
    getName: () => 'VFX',
    getComponentChain: () => ({ getComponentCount: () => 1, getComponentAtIndex: () => opacity }),
  };
  const items = [{ ...v2, getTrackIndex: () => 0 }, v2];
  const project = {
    getActiveSequence: () => ({ getSelection: () => ({ getTrackItems: () => items }) }),
    executeTransaction: (build: (compound: unknown) => void) => build({ addAction: (action: () => void) => action() }),
  };
  const host = createUxpAdapter({ Project: { getActiveProject: () => project } });
  await expect(host.call('diffRun', { blendValue: 19 })).resolves.toMatchObject({ name: 'VFX' });
  expect(blend).toBe(19);
  await expect(host.call('diffBlend', { mode: 'toggle', blendValue: 19 })).resolves.toMatchObject({ blend: 'normal' });
  expect(blend).toBe(0);
  await expect(host.call('diffBlend', { mode: 'toggle', blendValue: 19 })).resolves.toMatchObject({ blend: 'difference' });
  expect(blend).toBe(19);
  await expect(host.call('diffRestore')).resolves.toMatchObject({ restored: ['VFX'] });
  expect(blend).toBe(0);
  items.pop();
  await expect(host.call('diffRun')).rejects.toMatchObject({ code: 'NO_TARGET' });
});
