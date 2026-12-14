import type { CatalogItem } from '../catalog/types';
import { isChosungQuery, toChosung } from './hangul';

export interface Match {
  score: number;
  /** Indices in the item name to highlight. */
  positions: number[];
}

export interface SearchResult {
  item: CatalogItem;
  score: number;
  positions: number[];
  /** Which field produced the match. */
  via: 'name' | 'keyword' | 'category' | 'matchName';
}

export interface SearchOptions {
  limit?: number;
  favorites?: ReadonlySet<string>;
  /** id → frecency boost (0–60). */
  boosts?: ReadonlyMap<string, number>;
}

interface Word {
  text: string;
  start: number;
}

const isAlnum = (c: string) => /[\p{L}\p{N}]/u.test(c);
const isUpper = (c: string) => c !== c.toLowerCase() && c === c.toUpperCase();
const isDigit = (c: string) => c >= '0' && c <= '9';

const wordCache = new Map<string, Word[]>();

/** Split a display name into words: spaces/punctuation, camelCase ("DeNoise", "ProcAmp") and letter↔digit edges. */
export function splitWords(name: string): Word[] {
  const hit = wordCache.get(name);
  if (hit) return hit;
  const words: Word[] = [];
  let cur = '';
  let start = 0;
  for (let i = 0; i < name.length; i++) {
    const c = name[i];
    if (!isAlnum(c)) {
      if (cur) words.push({ text: cur.toLowerCase(), start });
      cur = '';
      continue;
    }
    const prev = name[i - 1];
    const boundary =
      cur.length > 0 &&
      ((isUpper(c) && prev !== undefined && !isUpper(prev) && isAlnum(prev)) ||
        (isDigit(c) !== isDigit(prev ?? '') && isAlnum(prev ?? '')));
    if (boundary) {
      words.push({ text: cur.toLowerCase(), start });
      cur = '';
    }
    if (!cur) start = i;
    cur += c;
  }
  if (cur) words.push({ text: cur.toLowerCase(), start });
  wordCache.set(name, words);
  return words;
}

const range = (from: number, len: number) => Array.from({ length: len }, (_, i) => from + i);

/**
 * Each space-separated token must be the prefix of a word, words in order.
 * 'w s' → Warp Stabilizer, 'g b' → Gaussian Blur, 'gaus bl' → Gaussian Blur.
 */
function wordPrefixMatch(words: Word[], tokens: string[]): Match | null {
  const positions: number[] = [];
  let wi = 0;
  let skipped = 0;
  let firstWord = -1;
  for (const tok of tokens) {
    let found = false;
    while (wi < words.length) {
      const w = words[wi];
      wi++;
      if (w.text.startsWith(tok)) {
        if (firstWord < 0) firstWord = wi - 1;
        positions.push(...range(w.start, tok.length));
        found = true;
        break;
      }
      if (firstWord >= 0) skipped++;
    }
    if (!found) return null;
  }
  const coverage = tokens.length / words.length;
  const score = 700 - firstWord * 25 - skipped * 18 + coverage * 40;
  return { score, positions };
}

/** Compact acronym: 'gb' → (G)aussian (B)lur, 'ws' → (W)arp (S)tabilizer. */
function acronymMatch(words: Word[], token: string): Match | null {
  if (token.length < 2 || words.length < 2) return null;
  const initials = words.map((w) => w.text[0]).join('');
  if (initials.startsWith(token)) {
    const coverage = token.length / words.length;
    return { score: 680 + coverage * 30, positions: words.slice(0, token.length).map((w) => w.start) };
  }
  // subsequence of initials
  const positions: number[] = [];
  let ti = 0;
  let gaps = 0;
  for (let wi = 0; wi < words.length && ti < token.length; wi++) {
    if (words[wi].text[0] === token[ti]) {
      positions.push(words[wi].start);
      ti++;
    } else if (ti > 0) gaps++;
  }
  if (ti < token.length) return null;
  return { score: 620 - gaps * 15, positions };
}

/** fzf-style subsequence with word-start and adjacency bonuses. */
function subsequenceMatch(name: string, query: string, words: Word[]): Match | null {
  const lower = name.toLowerCase();
  const q = query.replace(/\s+/g, '');
  if (!q) return null;
  const starts = new Set(words.map((w) => w.start));
  const positions: number[] = [];
  let score = 0;
  let li = 0;
  let prev = -2;
  for (const ch of q) {
    // prefer the next occurrence that sits on a word start
    let idx = lower.indexOf(ch, li);
    if (idx < 0) return null;
    const wordStartIdx = [...starts].filter((s) => s >= li && lower[s] === ch).sort((a, b) => a - b)[0];
    if (wordStartIdx !== undefined && idx !== prev + 1 && wordStartIdx - idx < 12) idx = wordStartIdx;
    if (starts.has(idx)) score += 12;
    if (idx === prev + 1) score += 9;
    else if (prev >= 0) score -= Math.min(idx - prev - 1, 8);
    positions.push(idx);
    prev = idx;
    li = idx + 1;
  }
  if (positions[0] !== 0 && !starts.has(positions[0])) score -= 10;
  return { score: 200 + score - (lower.length - q.length) * 0.5, positions };
}

/** Score one string against the query. */
export function scoreText(text: string, rawQuery: string): Match | null {
  const query = rawQuery.trim().toLowerCase();
  if (!query) return { score: 0, positions: [] };
  const lower = text.toLowerCase();

  if (lower === query) return { score: 1000, positions: range(0, text.length) };
  if (lower.startsWith(query)) return { score: 900 - (lower.length - query.length), positions: range(0, query.length) };

  if (isChosungQuery(query)) {
    const cho = toChosung(text).replace(/\s+/g, ' ');
    const q = query.replace(/\s+/g, '');
    const compact = toChosung(text);
    const idx = compact.replace(/\s/g, '').indexOf(q);
    if (idx < 0) return null;
    // map compact index back to original positions (skipping spaces)
    const positions: number[] = [];
    let seen = 0;
    for (let i = 0; i < compact.length && positions.length < q.length; i++) {
      if (/\s/.test(compact[i])) continue;
      if (seen >= idx) positions.push(i);
      seen++;
    }
    return { score: (idx === 0 ? 760 : 600) - cho.length * 0.5, positions };
  }

  const words = splitWords(text);
  const tokens = query.split(/\s+/).filter(Boolean);
  const candidates: Match[] = [];

  const wp = wordPrefixMatch(words, tokens);
  if (wp) candidates.push(wp);
  if (tokens.length === 1) {
    const ac = acronymMatch(words, tokens[0]);
    if (ac) candidates.push(ac);
  }
  const sub = lower.indexOf(query);
  if (sub >= 0) candidates.push({ score: 520 - sub * 2, positions: range(sub, query.length) });
  if (candidates.length === 0) {
    const fz = subsequenceMatch(text, query, words);
    if (fz) candidates.push(fz);
  }
  if (candidates.length === 0) return null;
  return candidates.reduce((a, b) => (b.score > a.score ? b : a));
}

/** Rank catalog items for a query. Empty query → popularity/boost order. */
export function search(items: readonly CatalogItem[], query: string, opts: SearchOptions = {}): SearchResult[] {
  const { limit = 50, favorites, boosts } = opts;
  const q = query.trim();
  const results: SearchResult[] = [];

  for (const item of items) {
    let best: Match | null = null;
    let via: SearchResult['via'] = 'name';
    if (q) {
      best = scoreText(item.name, q);
      for (const kw of item.keywords ?? []) {
        const m = scoreText(kw, q);
        if (m && (!best || m.score * 0.82 > best.score)) {
          best = { score: m.score * 0.82, positions: best?.positions ?? [] };
          via = 'keyword';
        }
      }
      if (!best) {
        const m = scoreText(item.category, q);
        if (m && m.score >= 500) {
          best = { score: m.score * 0.5, positions: [] };
          via = 'category';
        }
      }
      if (!best && item.matchName && q.length >= 3 && item.matchName.toLowerCase().includes(q.toLowerCase())) {
        best = { score: 180, positions: [] };
        via = 'matchName';
      }
      if (!best) continue;
    }
    let score = best?.score ?? 0;
    score += (item.popularity ?? 1) * 6;
    if (favorites?.has(item.id)) score += 40;
    score += boosts?.get(item.id) ?? 0;
    results.push({ item, score, positions: best?.positions ?? [], via });
  }

  results.sort((a, b) => b.score - a.score || a.item.name.localeCompare(b.item.name));
  return results.slice(0, limit);
}
