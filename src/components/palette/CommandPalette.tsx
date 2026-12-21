import { Keyboard, Search, Settings2, X } from 'lucide-react';
import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type RefObject } from 'react';
import { useExecutor, type ExecuteOptions } from '../../app/actions';
import { useCatalog } from '../../app/useCatalog';
import { FILTERS, matchesFilter, type CatalogFilter, type CatalogItem } from '../../lib/catalog';
import { search, type SearchResult } from '../../lib/search/fuzzy';
import { useStore } from '../../lib/store/createStore';
import { favoritesStore, frecencyBoosts, recentsStore, settingsStore, toggleFavorite } from '../../lib/store/stores';
import { cn } from '../ui/cn';
import { Kbd } from '../ui/Kbd';
import { ResultRow } from './ResultRow';
import { ShortcutHelp } from './ShortcutHelp';

type Row = { type: 'header'; label: string; key: string } | { type: 'item'; result: SearchResult; key: string };

export interface CommandPaletteProps {
  /**
   * docked — Search tab inside the panel (filter row, compact footer)
   * modal  — Quick Apply that replaces the whole panel
   * window — modeless CEP search and browser preview
   */
  variant: 'docked' | 'modal' | 'window';
  onClose?: () => void;
  /** Gear button (modal / window). */
  onOpenSettings?: () => void;
  /** Focus the input on mount and whenever this number changes. */
  focusSignal?: number;
}

export function CommandPalette({ variant, onClose, onOpenSettings, focusSignal = 0 }: CommandPaletteProps) {
  const { items, unverified } = useCatalog();
  const favorites = useStore(favoritesStore);
  const recents = useStore(recentsStore);
  const settings = useStore(settingsStore);
  const { execute } = useExecutor();

  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<CatalogFilter>('all');
  const [active, setActive] = useState(0);
  const [running, setRunning] = useState<string | null>(null);
  const [help, setHelp] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const listId = useId();
  const quick = variant !== 'docked';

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
    section('Recent', recents.map((r) => poolById.get(r.id)).filter((i): i is CatalogItem => !!i).slice(0, 8));
    section(
      filter === 'all' ? 'Suggested' : FILTERS.find((f) => f.id === filter)!.label,
      search(pool, '', { boosts, limit: filter === 'all' ? 24 : 200 }).map((r) => r.item),
    );
    return out;
  }, [query, pool, favSet, boosts, favorites, recents, filter]);

  const itemRows = useMemo(() => rows.filter((r): r is Extract<Row, { type: 'item' }> => r.type === 'item'), [rows]);
  const current = itemRows[Math.min(active, itemRows.length - 1)]?.result.item;

  const focusInput = useCallback((select = false) => {
    inputRef.current?.focus();
    if (select) inputRef.current?.select();
  }, []);

  useEffect(() => focusInput(focusSignal > 0), [focusSignal, focusInput]);

  useLayoutEffect(() => {
    if (variant !== 'window' || !focusSignal) return;
    setQuery('');
    setActive(0);
    setFilter('all');
    setHelp(false);
    if (listRef.current) listRef.current.scrollTop = 0;
    focusInput();
  }, [focusSignal, variant, focusInput]);

  // Floating window: every time it is brought up (shortcut / menu), focus + select the query.
  useEffect(() => {
    if (variant !== 'window') return;
    const onFocus = () => { if (!document.hidden) focusInput(true); };
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onFocus);
    return () => {
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onFocus);
    };
  }, [variant, focusInput]);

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
        if (variant === 'modal' && item.ref !== 'palette.open' && (item.kind === 'command' || settingsStore.get().closePaletteOnApply)) onClose?.();
        const navigating = item.kind === 'command' && (item.ref === 'palette.open' || item.ref?.startsWith('nav.'));
        if (variant === 'window' && !navigating && settingsStore.get().closePaletteOnApply) onClose?.();
      } finally {
        setRunning(null);
      }
    },
    [execute, running, variant, onClose],
  );

  const setFilterAndReset = (f: CatalogFilter) => {
    setFilter(f);
    setActive(0);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.nativeEvent.isComposing || e.nativeEvent.keyCode === 229) return;
    const mod = e.metaKey || e.ctrlKey;
    const step = (delta: number) => {
      e.preventDefault();
      if (itemRows.length) setActive((a) => (a + delta + itemRows.length) % itemRows.length);
    };
    if (e.key === 'ArrowDown' || (e.ctrlKey && !e.altKey && !e.shiftKey && e.key === 'n')) step(1);
    else if (e.key === 'ArrowUp' || (e.ctrlKey && !e.altKey && !e.shiftKey && e.key === 'p')) step(-1);
    else if (e.key === 'PageDown') {
      e.preventDefault();
      setActive((a) => Math.max(0, Math.min(itemRows.length - 1, a + 10)));
    } else if (e.key === 'PageUp') {
      e.preventDefault();
      setActive((a) => Math.max(0, a - 10));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (current) void run(current, e.altKey ? { placement: 'start' } : e.shiftKey ? { placement: 'both' } : undefined);
    } else if (mod && !e.altKey && !e.shiftKey && e.code === 'KeyD') {
      e.preventDefault();
      if (current) toggleFavorite(current.id);
    } else if (e.key === 'Tab') {
      e.preventDefault();
      const i = FILTERS.findIndex((f) => f.id === filter);
      setFilterAndReset(FILTERS[(i + (e.shiftKey ? -1 : 1) + FILTERS.length) % FILTERS.length].id);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      if (help) setHelp(false);
      else if (variant === 'window') onClose?.();
      else if (query) {
        setQuery('');
        setActive(0);
      } else onClose?.();
    }
  };

  let itemIndex = -1;
  const filterLabel = FILTERS.find((f) => f.id === filter)!.label;

  return (
    <div className={cn('relative flex min-h-0 flex-col', quick && 'h-full bg-ui-raised')}>
      {/* ── search bar ── */}
      {quick ? (
        <div className="flex h-10 shrink-0 items-center gap-2 border-b border-ui-line px-3">
          <Search className="h-4 w-4 shrink-0 text-ui-muted" strokeWidth={1.75} />
          <SearchInput inputRef={inputRef} query={query} setQuery={setQuery} setActive={setActive} onKeyDown={onKeyDown} listId={listId} big />
          {filter !== 'all' && (
            <button type="button" onClick={() => setFilterAndReset('all')} title="Filter (Tab to cycle, click to clear)" className="shrink-0 rounded-sm border border-ui-line2 px-1.5 text-[11px] text-ui-dim hover:text-ui-text">
              {filterLabel}
            </button>
          )}
          {onOpenSettings && (
            <button
              type="button"
              aria-label="Settings"
              title="Settings"
              onClick={onOpenSettings}
              className="grid h-6 w-6 shrink-0 place-items-center rounded-md text-ui-muted hover:bg-ui-hover hover:text-ui-text"
            >
              <Settings2 className="h-3.5 w-3.5" strokeWidth={1.75} />
            </button>
          )}
        </div>
      ) : (
        <div className="shrink-0 px-2.5 pt-2.5">
          <div className="flex h-7 items-center gap-2 rounded-md border border-ui-line bg-ui-field px-2 focus-within:border-ui-accent">
            <Search className="h-3.5 w-3.5 shrink-0 text-ui-muted" strokeWidth={1.75} />
            <SearchInput inputRef={inputRef} query={query} setQuery={setQuery} setActive={setActive} onKeyDown={onKeyDown} listId={listId} />
            {query ? (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => {
                  setQuery('');
                  setActive(0);
                  focusInput();
                }}
                className="text-ui-faint hover:text-ui-text"
              >
                <X className="h-3 w-3" />
              </button>
            ) : (
              <Kbd keys={settings.shortcuts['palette.open']} />
            )}
          </div>
          <div className="no-scrollbar flex gap-3 overflow-x-auto px-0.5 pb-1 pt-2">
            {FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => {
                  setFilterAndReset(f.id);
                  focusInput();
                }}
                className={cn('shrink-0 text-[11px]', filter === f.id ? 'text-ui-text underline decoration-ui-accent decoration-2 underline-offset-[5px]' : 'text-ui-muted hover:text-ui-dim')}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* ── results ── */}
      <div ref={listRef} id={listId} role="listbox" aria-label="Results" className={cn('relative min-h-0 flex-1 overflow-y-auto py-1', !quick && 'border-t border-ui-line')}>
        {rows.map((row) => {
          if (row.type === 'header') {
            return (
              <div key={row.key} className="section-label px-2.5 pb-0.5 pt-2 first:pt-1">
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
              dense={!quick}
              active={idx === active}
              favorite={favSet.has(item.id)}
              unverified={unverified.has(item.id)}
              running={running === item.id}
              onHover={() => idx !== active && setActive(idx)}
              onRun={() => void run(item)}
              onToggleFavorite={() => toggleFavorite(item.id)}
            />
          );
        })}
        {itemRows.length === 0 && <div className="px-3 py-3 text-ui-muted">No matches for “{query}”. Try first letters — g b, w s, ㄷㅈㅂ.</div>}
      </div>

      {/* ── shortcut help popover ── */}
      {help && (
        <div className="absolute inset-x-2 bottom-8 z-10 max-h-[85%] overflow-y-auto rounded-md border border-ui-line2 bg-ui-raised p-3 shadow-[0_8px_24px_rgba(0,0,0,0.6)]">
          <button type="button" aria-label="Close shortcut help" onClick={() => setHelp(false)} className="absolute right-2 top-2 text-ui-faint hover:text-ui-text">
            <X className="h-3 w-3" />
          </button>
          <ShortcutHelp />
        </div>
      )}

      {/* ── one-line footer ── */}
      <div className="flex h-6 shrink-0 items-center gap-2 whitespace-nowrap min-[370px]:gap-3 border-t border-ui-line px-2.5 text-[11px] text-ui-muted">
        <span className="flex items-center gap-1">
          {current?.kind === 'command' ? 'Run' : 'Apply'} <Kbd keys="Enter" />
        </span>
        {quick ? (
          <span className="flex items-center gap-1">
            Close <Kbd keys="Esc" />
          </span>
        ) : (
          <span className="hidden items-center gap-1 min-[340px]:flex">
            Favorite <Kbd keys="Ctrl+D" />
          </span>
        )}
        <button type="button" onClick={() => setHelp((h) => !h)} aria-expanded={help} className={cn('flex items-center gap-1 hover:text-ui-text', help && 'text-ui-text')}>
          <Keyboard className="h-3 w-3" strokeWidth={1.75} /> Keyboard Shortcut
        </button>
        <span className="ml-auto hidden shrink-0 min-[370px]:inline">{itemRows.length} items</span>
      </div>
    </div>
  );
}

function SearchInput({
  inputRef,
  query,
  setQuery,
  setActive,
  onKeyDown,
  listId,
  big,
}: {
  inputRef: RefObject<HTMLInputElement | null>;
  query: string;
  setQuery: (q: string) => void;
  setActive: (n: number) => void;
  onKeyDown: (e: KeyboardEvent<HTMLInputElement>) => void;
  listId: string;
  big?: boolean;
}) {
  return (
    <input
      data-pqa-search=""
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
      aria-controls={listId}
      aria-label="Search effects and commands"
      placeholder={big ? 'Search effects, presets, commands…' : 'Search effects…  (g b, w s, ㄷㅈㅂ)'}
      className={cn('min-w-0 flex-1 bg-transparent text-ui-text outline-none placeholder:text-ui-faint', big ? 'text-[14px]' : 'text-[12px]')}
    />
  );
}
