import { AlertTriangle, Star } from 'lucide-react';
import { memo } from 'react';
import { itemPath, type CatalogItem } from '../../lib/catalog';
import { cn } from '../ui/cn';
import { Kbd } from '../ui/Kbd';
import { Spinner } from '../ui/Spinner';
import { Highlight } from './Highlight';
import { KindIcon } from './KindIcon';

interface Props {
  item: CatalogItem;
  positions: readonly number[];
  active: boolean;
  favorite: boolean;
  unverified: boolean;
  running: boolean;
  dense?: boolean;
  onHover: () => void;
  onRun: () => void;
  onToggleFavorite: () => void;
}

/** One dense line: [icon] Name ……… Category > Subcategory [Apply ↵]. Active row = solid selection blue. */
export const ResultRow = memo(function ResultRow({ item, positions, active, favorite, unverified, running, dense, onHover, onRun, onToggleFavorite }: Props) {
  return (
    <div
      role="option"
      aria-selected={active}
      data-active={active || undefined}
      title={item.description ?? `${item.name} — ${itemPath(item)}`}
      onMouseMove={onHover}
      onClick={onRun}
      className={cn(
        'group flex cursor-default select-none items-center gap-2 px-2.5',
        dense ? 'h-[24px]' : 'h-[26px]',
        active ? 'bg-ui-accent text-white' : 'text-ui-text hover:bg-ui-hover',
      )}
    >
      <KindIcon item={item} className={active ? 'text-white' : 'text-ui-muted'} />
      <span className={cn('min-w-0 flex-1 truncate', active ? 'text-white' : 'text-ui-dim')}>
        <Highlight text={item.name} positions={positions} />
      </span>
      {unverified && (
        <span title="Not reported by this Premiere build (or localized name). Apply still tries its matchName.">
          <AlertTriangle className={cn('h-3 w-3', active ? 'text-white/80' : 'text-ui-faint')} strokeWidth={1.75} />
        </span>
      )}
      <button
        type="button"
        aria-label={favorite ? 'Remove from favorites' : 'Add to favorites'}
        onClick={(e) => {
          e.stopPropagation();
          onToggleFavorite();
        }}
        className={cn('shrink-0', favorite ? 'opacity-100' : 'opacity-0 group-hover:opacity-100', active ? 'text-white' : 'text-ui-muted hover:text-ui-text')}
      >
        <Star className="h-3 w-3" strokeWidth={1.75} fill={favorite ? 'currentColor' : 'none'} />
      </button>
      <span className={cn('shrink-0 truncate text-right text-[11px]', active ? 'hidden max-w-[32%] text-white/75 min-[370px]:inline min-[500px]:max-w-[46%]' : 'max-w-[40%] text-ui-muted')}>{itemPath(item)}</span>
      {running ? (
        <Spinner className="text-white" />
      ) : active ? (
        <span className="flex shrink-0 items-center gap-1 text-[11px] text-white/90">
          {item.kind === 'command' ? 'Run' : 'Apply'} <Kbd keys="Enter" onAccent />
        </span>
      ) : item.shortcut ? (
        <Kbd keys={item.shortcut} className="hidden min-[380px]:inline-flex" />
      ) : null}
    </div>
  );
});
