import { AnimatePresence, LayoutGroup, motion } from 'framer-motion';
import { Search, Sparkles, X } from 'lucide-react';
import { useCallback, useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { useExecutor, type ExecuteOptions } from '../../app/actions';
import { useHost } from '../../app/HostProvider';
import { useCatalog } from '../../app/useCatalog';
import { FILTERS, matchesFilter, type CatalogFilter, type CatalogItem } from '../../lib/catalog';
import { search, type SearchResult } from '../../lib/search/fuzzy';
import { useStore } from '../../lib/store/createStore';
import { favoritesStore, frecencyBoosts, recentsStore, settingsStore, toggleFavorite } from '../../lib/store/stores';
import { cn } from '../ui/cn';
import { Kbd } from '../ui/Kbd';
import { spring } from '../ui/motion';
import { ResultRow } from './ResultRow';

type Row = { type: 'header'; label: string; key: string } | { type: 'item'; result: SearchResult; key: string };

export interface CommandPaletteProps {
  variant: 'docked' | 'modal' | 'window';
  onClose?: () => void;
  /** Focus the input on mount and whenever this number changes. */
  focusSignal?: number;
}

const PLACEHOLDERS = ['Search effects, transitions, presets…', "Try 'g b' → Gaussian Blur", "Try 'w s' → Warp Stabilizer", "Try 'l c' → Lumetri Color", '한글 · 초성 검색: ㄷㅈㅂ → 디졸브'];

export function CommandPalette({ variant, onClose, focusSignal = 0 }: CommandPaletteProps) {
  const { items, unverified } = useCatalog();
  const favorites = useStore(favoritesStore);
  const recents = useStore(recentsStore);
  const settings = useStore(settingsStore);
  const { host } = useHost();
  const { execute } = useExecutor();

  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<CatalogFilter>('all');
  const [active, setActive] = useState(0);
  const [running, setRunning] = useState<string | null>(null);
  const [placeholder, setPlaceholder] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const layoutGroup = useId();

  const favSet = useMemo(() => new Set(favorites), [favorites]);
  const boosts = useMemo(() => frecencyBoosts(recents), [recents]);

  const pool = useMemo(
    () => items.filter((i) => matchesFilter(i, filter) && (settings.showUnverified || !unverified.has(i.id))),
    [items, filter, settings.showUnverified, unverified],
  );

  const rows = useMemo<Row[]>(() => {
    const q = query.trim();
    if (q) {
      return search(pool, q, { favorites: favSet, boosts, limit: 60 }).map((r) => ({ type: 'item', result: r, key: r.item.id }));
    }
    const out: Row[] = [];
    const used = new Set<string>();
    const poolById = new Map(pool.map((i) => [i.id, i]));
    const section = (label: string, list: CatalogItem[]) => {
      const fresh = list.filter((i) => !used.has(i.id));
      if (fresh.length === 0) return;
      out.push({ type: 'header', label, key: `h-${label}` });
      for (const item of fresh) {
        used.add(item.id);
        out.push({ type: 'item', result: { item, score: 0, positions: [], via: 'name' }, key: `${label}-${item.id}` });
      }
    };
    section('Favorites', favorites.map((id) => poolById.get(id)).filter((i): i is CatalogItem => !!i));
    section('Recent', recents.map((r) => poolById.get(r.id)).filter((i): i is CatalogItem => !!i).slice(0, 6));
    section(
      filter === 'all' ? 'Suggested' : FILTERS.find((f) => f.id === filter)!.label,
      search(pool, '', { boosts, limit: filter === 'all' ? 24 : 200 }).map((r) => r.item),
    );
    return out;
  }, [query, pool, favSet, boosts, favorites, recents, filter]);

  const itemRows = useMemo(() => rows.filter((r): r is Extract<Row, { type: 'item' }> => r.type === 'item'), [rows]);
  const current = itemRows[Math.min(active, itemRows.length - 1)]?.result.item;

  useEffect(() => {
    inputRef.current?.focus();
  }, [focusSignal]);

  useEffect(() => {
    if (query) return;
    const id = window.setInterval(() => setPlaceholder((p) => (p + 1) % PLACEHOLDERS.length), 3200);
    return () => window.clearInterval(id);
  }, [query]);

  useEffect(() => {
    const el = listRef.current?.querySelector('[data-active]');
    el?.scrollIntoView({ block: 'nearest' });
  }, [active, rows]);

  const run = useCallback(
    async (item: CatalogItem, opts?: ExecuteOptions) => {
      if (running) return;
      setRunning(item.id);
      try {
        const ok = await execute(item, opts);
        if (!ok) return;
        if (variant === 'modal') onClose?.();
        if (variant === 'window' && settingsStore.get().closePaletteOnApply && item.kind !== 'command') host.close?.();
      } finally {
        setRunning(null);
      }
    },
    [execute, running, variant, onClose, host],
  );

  const move = (delta: number) => {
    if (itemRows.length === 0) return;
    setActive((a) => (a + delta + itemRows.length) % itemRows.length);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    const mod = e.metaKey || e.ctrlKey;
    if (e.key === 'ArrowDown' || (e.ctrlKey && e.key === 'n')) {
      e.preventDefault();
      move(1);
    } else if (e.key === 'ArrowUp' || (e.ctrlKey && e.key === 'p')) {
      e.preventDefault();
      move(-1);
    } else if (e.key === 'PageDown') {
      e.preventDefault();
      setActive((a) => Math.min(itemRows.length - 1, a + 8));
    } else if (e.key === 'PageUp') {
      e.preventDefault();
      setActive((a) => Math.max(0, a - 8));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (!current) return;
      void run(current, e.altKey ? { placement: 'start' } : e.shiftKey ? { placement: 'both' } : undefined);
    } else if (mod && e.code === 'KeyD') {
      e.preventDefault();
      if (current) toggleFavorite(current.id);
    } else if (e.key === 'Tab') {
      e.preventDefault();
      const i = FILTERS.findIndex((f) => f.id === filter);
      setFilter(FILTERS[(i + (e.shiftKey ? -1 : 1) + FILTERS.length) % FILTERS.length].id);
      setActive(0);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      if (query) {
        setQuery('');
        setActive(0);
      }
      else if (onClose) onClose();
      else if (variant === 'window') host.close?.();
    }
  };

  const isTransition = current?.kind === 'video-transition' || current?.kind === 'audio-transition';
  let itemIndex = -1;

  return (
    <div className={cn('flex min-h-0 flex-col', variant !== 'docked' && 'h-full')}>
      {/* search field */}
      <div className="relative flex items-center gap-2.5 px-3 pt-3">
        <div className="relative flex h-11 flex-1 items-center gap-2.5 rounded-[12px] bg-black/25 px-3 ring-1 ring-white/[0.08] transition-shadow focus-within:ring-accent/50 focus-within:shadow-[0_0_0_4px_rgba(124,140,255,0.12)]">
          <Search className="h-4 w-4 shrink-0 text-ink-300" />
          <div className="relative min-w-0 flex-1">
            <input
              ref={inputRef}
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setActive(0);
              }}
              onKeyDown={onKeyDown}
              autoFocus
              spellCheck={false}
              autoComplete="off"
              role="combobox"
              aria-expanded="true"
              aria-controls={`${layoutGroup}-list`}
              aria-label="Search effects and commands"
              className="w-full bg-transparent text-[14px] text-white outline-none placeholder:text-transparent"
            />
            {!query && (
              <AnimatePresence mode="wait" initial={false}>
                <motion.span
                  key={placeholder}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={spring.smooth}
                  className="pointer-events-none absolute inset-0 truncate text-[14px] leading-[20px] text-ink-400"
                >
                  {PLACEHOLDERS[placeholder]}
                </motion.span>
              </AnimatePresence>
            )}
          </div>
          {query ? (
            <button type="button" aria-label="Clear search" onClick={() => {
                setQuery('');
                setActive(0);
                inputRef.current?.focus();
              }} className="rounded-md p-0.5 text-ink-400 hover:bg-white/10 hover:text-white">
              <X className="h-3.5 w-3.5" />
            </button>
          ) : (
            variant === 'docked' && <Kbd keys="Ctrl+K" subtle />
          )}
        </div>
      </div>

      {/* filter chips */}
      <div className="no-scrollbar flex gap-1 overflow-x-auto px-3 pb-1 pt-2.5">
        {FILTERS.map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => {
              setFilter(f.id);
              setActive(0);
              inputRef.current?.focus();
            }}
            className={cn(
              'relative shrink-0 rounded-full px-2.5 py-1 text-[11.5px] font-medium transition-colors',
              filter === f.id ? 'text-white' : 'text-ink-400 hover:text-ink-100',
            )}
          >
            {filter === f.id && (
              <motion.span layoutId={`chip-${layoutGroup}`} transition={spring.layout} className="absolute inset-0 -z-0 rounded-full bg-white/[0.09] ring-1 ring-white/[0.1]" />
            )}
            <span className="relative">{f.label}</span>
          </button>
        ))}
      </div>

      {/* results */}
      <div ref={listRef} id={`${layoutGroup}-list`} role="listbox" aria-label="Results" className="relative min-h-0 flex-1 overflow-y-auto px-1.5 pb-2">
        <LayoutGroup id={layoutGroup}>
          {rows.map((row) => {
            if (row.type === 'header') {
              return (
                <div key={row.key} className="px-3 pb-1 pt-3 text-[10.5px] font-semibold uppercase tracking-[0.08em] text-ink-400">
                  {row.label}
                </div>
              );
            }
            itemIndex++;
            const idx = itemIndex;
            const { item, positions } = row.result;
            return (
              <ResultRow
                key={row.key}
                item={item}
                positions={positions}
                active={idx === active}
                favorite={favSet.has(item.id)}
                unverified={unverified.has(item.id)}
                running={running === item.id}
                layoutGroup={layoutGroup}
                onHover={() => idx !== active && setActive(idx)}
                onRun={() => void run(item)}
                onToggleFavorite={() => toggleFavorite(item.id)}
              />
            );
          })}
        </LayoutGroup>
        {itemRows.length === 0 && (
          <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="flex flex-col items-center gap-2 px-6 py-10 text-center">
            <Sparkles className="h-5 w-5 text-ink-400" />
            <div className="text-[13px] text-ink-200">No matches for “{query}”</div>
            <div className="text-[11.5px] text-ink-400">Try first letters — “g b”, “w s”, “cd” — or Sync Installed Effects for third-party plug-ins.</div>
          </motion.div>
        )}
      </div>

      {/* footer */}
      <div className="flex h-9 shrink-0 items-center justify-between gap-2 border-t hairline px-3 text-[11px] text-ink-400">
        <span className="truncate">
          {itemRows.length} {itemRows.length === 1 ? 'result' : 'results'}
          {current && <span className="hidden text-ink-500 min-[380px]:inline"> · {current.category}</span>}
        </span>
        <span className="flex shrink-0 items-center gap-3">
          <span className="flex items-center gap-1">
            <Kbd keys="Enter" subtle /> {current?.kind === 'command' ? 'Run' : 'Apply'}
          </span>
          {isTransition && (
            <span className="hidden items-center gap-1 min-[420px]:flex">
              <Kbd keys="Alt+Enter" subtle /> Start
            </span>
          )}
          <span className="hidden items-center gap-1 min-[360px]:flex">
            <Kbd keys="Ctrl+D" subtle /> Fav
          </span>
          <span className="hidden items-center gap-1 min-[460px]:flex">
            <Kbd keys="Tab" subtle /> Filter
          </span>
        </span>
      </div>
    </div>
  );
}
