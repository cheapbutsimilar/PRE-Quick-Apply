import { describe, expect, it } from 'vitest';
import { BUILTIN_CATALOG, COMMANDS } from '../src/lib/catalog';
import { isChosungQuery, toChosung } from '../src/lib/search/hangul';
import { scoreText, search, splitWords } from '../src/lib/search/fuzzy';

const ALL = [...BUILTIN_CATALOG, ...COMMANDS];
const top = (q: string, n = 1) => search(ALL, q, { limit: n }).map((r) => r.item.name);

describe('acronym / first-letter search', () => {
  it.each([
    ['w s', 'Warp Stabilizer'],
    ['g b', 'Gaussian Blur'],
    ['l c', 'Lumetri Color'],
    ['ws', 'Warp Stabilizer'],
    ['gb', 'Gaussian Blur'],
    ['lc', 'Lumetri Color'],
    ['c d', 'Cross Dissolve'],
    ['d t b', 'Dip to Black'],
    ['u k', 'Ultra Key'],
    ['b c', 'Brightness & Contrast'],
    ['h f', 'Horizontal Flip'],
  ])('%s → %s', (q, expected) => {
    expect(top(q)[0]).toBe(expected);
  });

  it('word-prefix tokens', () => {
    expect(top('warp stab')[0]).toBe('Warp Stabilizer');
    expect(top('gaus bl')[0]).toBe('Gaussian Blur');
    expect(top('lum')[0]).toBe('Lumetri Color');
  });

  it('substring & fuzzy subsequence', () => {
    expect(top('stabil')[0]).toBe('Warp Stabilizer');
    expect(top('dissolve', 3)).toContain('Cross Dissolve');
    expect(top('gausian')[0]).toBe('Gaussian Blur'); // typo: missing "s" still a subsequence
  });

  it('a name match beats a keyword match ("blur" → Gaussian Blur, not Mosaic via "blur face")', () => {
    expect(top('blur')[0]).toBe('Gaussian Blur');
  });

  it('keywords and aliases', () => {
    expect(top('green screen')[0]).toBe('Ultra Key');
    expect(top('stabilize')[0]).toBe('Warp Stabilizer');
    expect(top('검수')[0]).toBe('VFX: Run Difference Check');
  });

  it('popularity breaks ties (Lumetri over Leave Color)', () => {
    const r = search(ALL, 'l c', { limit: 5 }).map((x) => x.item.name);
    expect(r.indexOf('Lumetri Color')).toBeLessThan(r.indexOf('Leave Color'));
  });

  it('favorites and frecency boosts reorder results', () => {
    const leave = BUILTIN_CATALOG.find((i) => i.name === 'Leave Color')!;
    const r = search(ALL, 'l c', { favorites: new Set([leave.id]), boosts: new Map([[leave.id, 60]]) });
    expect(r[0].item.name).toBe('Leave Color');
  });

  it('returns highlight positions on the name', () => {
    const m = scoreText('Gaussian Blur', 'g b')!;
    expect(m.positions).toEqual([0, 9]);
  });

  it('returns nothing for gibberish', () => {
    expect(search(ALL, 'zzqxj')).toHaveLength(0);
  });

  it('empty query lists by popularity', () => {
    const r = search(BUILTIN_CATALOG, '', { limit: 3 });
    expect(r).toHaveLength(3);
    expect(r.every((x) => (x.item.popularity ?? 0) >= 9)).toBe(true);
  });
});

describe('word splitting', () => {
  it('splits camelCase, punctuation and digits', () => {
    expect(splitWords('DeNoise').map((w) => w.text)).toEqual(['de', 'noise']);
    expect(splitWords('4-Color Gradient').map((w) => w.text)).toEqual(['4', 'color', 'gradient']);
    expect(splitWords('Graphic Equalizer (10 Bands)').map((w) => w.text)).toEqual(['graphic', 'equalizer', '10', 'bands']);
  });
});

describe('Korean (초성) search', () => {
  it('decomposes initial consonants', () => {
    expect(toChosung('디졸브')).toBe('ㄷㅈㅂ');
    expect(toChosung('Lumetri 색보정')).toBe('Lumetri ㅅㅂㅈ');
    expect(isChosungQuery('ㄷㅈㅂ')).toBe(true);
    expect(isChosungQuery('디졸브')).toBe(false);
  });

  it('finds items by Korean alias keywords and chosung', () => {
    expect(top('디졸브')[0]).toBe('Cross Dissolve');
    expect(top('ㄷㅈㅂ')[0]).toBe('Cross Dissolve');
    expect(top('흑백')[0]).toBe('Black & White');
    expect(top('ㅁㅈㅇㅋ')[0]).toBe('Mosaic');
  });

  it('matches localized names reported by Premiere', () => {
    const item = { id: 'x', kind: 'video-effect' as const, name: '가우시안 흐림', matchName: '', category: 'Installed', source: 'installed' as const };
    expect(search([item], 'ㄱㅇㅅㅇ')[0]?.item.name).toBe('가우시안 흐림');
    expect(search([item], '흐림')[0]?.positions).toEqual([5, 6]);
  });
});
