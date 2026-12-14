import { describe, expect, it } from 'vitest';
import { BUILTIN_CATALOG, COMMANDS, mergeInstalled } from '../src/lib/catalog';

describe('catalog', () => {
  it('has unique ids', () => {
    const ids = [...BUILTIN_CATALOG, ...COMMANDS].map((i) => i.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('every built-in has a matchName and category', () => {
    for (const i of BUILTIN_CATALOG) {
      expect(i.matchName, i.name).toBeTruthy();
      expect(i.category, i.name).toBeTruthy();
    }
  });

  it('matchNames are unique per kind', () => {
    for (const kind of ['video-effect', 'audio-effect', 'video-transition', 'audio-transition']) {
      const names = BUILTIN_CATALOG.filter((i) => i.kind === kind).map((i) => i.matchName);
      expect(new Set(names).size, kind).toBe(names.length);
    }
  });

  it('covers every kind', () => {
    const count = (k: string) => BUILTIN_CATALOG.filter((i) => i.kind === k).length;
    expect(count('video-effect')).toBeGreaterThan(100);
    expect(count('audio-effect')).toBeGreaterThan(40);
    expect(count('video-transition')).toBeGreaterThan(30);
    expect(count('audio-transition')).toBe(3);
  });

  it('includes the headline effects with known matchNames', () => {
    const byName = new Map(BUILTIN_CATALOG.map((i) => [i.name, i.matchName]));
    expect(byName.get('Gaussian Blur')).toBe('AE.ADBE Gaussian Blur 2');
    expect(byName.get('Lumetri Color')).toBe('AE.ADBE Lumetri');
    expect(byName.get('Warp Stabilizer')).toBe('AE.ADBE SubspaceStabilizer');
    expect(byName.get('Crop')).toBe('AE.ADBE Crop');
  });

  it('merges installed lists: verifies built-ins, adds third-party, flags unreported', () => {
    const videoNames = BUILTIN_CATALOG.filter((i) => i.kind === 'video-effect' && i.name !== 'Write-on').map((i) => i.name);
    const merged = mergeInstalled(BUILTIN_CATALOG, {
      videoEffects: [...videoNames, 'Halation Pro', 'Halation Pro', '가우시안 흐림'],
      audioEffects: [],
      videoTransitions: [],
      audioTransitions: [],
    });
    const added = merged.items.filter((i) => i.source === 'installed').map((i) => i.name);
    expect(added).toEqual(['Halation Pro', '가우시안 흐림']);
    expect(merged.unverified.has('vfx.write-on')).toBe(true);
    expect(merged.unverified.has('vfx.gaussian-blur')).toBe(false);
    // empty lists leave other kinds untouched
    expect([...merged.unverified].some((id) => id.startsWith('afx.'))).toBe(false);
  });
});
