import { describe, expect, it } from 'vitest';
import { createStore } from '../src/lib/store/createStore';
import { frecencyBoosts, recordUse, recentsStore, settingsStore } from '../src/lib/store/stores';

describe('stores', () => {
  it('persists to localStorage and sanitizes bad data', () => {
    localStorage.setItem('pqa:t1', '{not json');
    const s = createStore<number[]>([], 't1');
    expect(s.get()).toEqual([]);
    s.set([1, 2]);
    expect(JSON.parse(localStorage.getItem('pqa:t1')!)).toEqual([1, 2]);
    const again = createStore<number[]>([], 't1');
    expect(again.get()).toEqual([1, 2]);
  });

  it('records recents most-recent-first with counts', () => {
    recentsStore.reset();
    recordUse('a', 1);
    recordUse('b', 2);
    recordUse('a', 3);
    expect(recentsStore.get().map((e) => [e.id, e.count])).toEqual([
      ['a', 2],
      ['b', 1],
    ]);
  });

  it('frecency favours frequent + recent', () => {
    const now = Date.now();
    const b = frecencyBoosts(
      [
        { id: 'often', count: 12, last: now - 1000 },
        { id: 'old', count: 12, last: now - 30 * 24 * 3600_000 },
        { id: 'once', count: 1, last: now - 1000 },
      ],
      now,
    );
    expect(b.get('often')!).toBeGreaterThan(b.get('once')!);
    expect(b.get('often')!).toBeGreaterThan(b.get('old')!);
    expect(Math.max(...b.values())).toBeLessThanOrEqual(60);
  });
});

it('rehydrates shortcuts from storage, migrates earlier settings and sanitizes invalid or duplicate bindings', () => {
  const reload = (shortcuts?: unknown) => {
    localStorage.setItem('pqa:settings', JSON.stringify({ reduceMotion: true, shortcuts }));
    window.dispatchEvent(new StorageEvent('storage', { key: 'pqa:settings' }));
    return settingsStore.get();
  };
  expect(reload()).toMatchObject({ reduceMotion: true, shortcuts: { 'palette.open': 'Shift+C' } });
  expect(reload({ 'palette.open': 'Ctrl+Shift+J', 'preset.0': 'F9', 'diff.toggleBlend': 'Alt+R', 'preset.1': 2 }).shortcuts)
    .toMatchObject({ 'palette.open': 'Ctrl+Shift+J', 'preset.0': 'F9', 'diff.toggleBlend': 'Alt+B', 'diff.restore': 'Alt+R', 'preset.1': 'Alt+2' });
  settingsStore.reset();
});
