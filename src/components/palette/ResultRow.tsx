import { motion } from 'framer-motion';
import { AlertTriangle, Star } from 'lucide-react';
import { memo } from 'react';
import { KIND_LABEL, type CatalogItem } from '../../lib/catalog';
import { cn } from '../ui/cn';
import { Kbd } from '../ui/Kbd';
import { spring } from '../ui/motion';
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
  layoutGroup: string;
  onHover: () => void;
  onRun: () => void;
  onToggleFavorite: () => void;
}

export const ResultRow = memo(function ResultRow({
  item,
  positions,
  active,
  favorite,
  unverified,
  running,
  layoutGroup,
  onHover,
  onRun,
  onToggleFavorite,
}: Props) {
  const subtitle = item.description ?? `${item.category} · ${KIND_LABEL[item.kind]}`;
  return (
    <div
      role="option"
      aria-selected={active}
      data-active={active || undefined}
      onMouseMove={onHover}
      onClick={onRun}
      className="group relative flex h-[46px] cursor-default select-none items-center gap-2.5 rounded-[10px] px-2.5"
    >
      {active && (
        <motion.div
          layoutId={`active-${layoutGroup}`}
          transition={spring.layout}
          className="absolute inset-0 rounded-[10px] bg-gradient-to-r from-white/[0.085] to-white/[0.04] ring-1 ring-white/[0.07]"
        >
          <span className="absolute left-0 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-r-full bg-accent shadow-[0_0_12px_rgba(124,140,255,0.9)]" />
        </motion.div>
      )}
      <span className="relative">
        <KindIcon item={item} />
      </span>
      <div className="relative min-w-0 flex-1">
        <div className={cn('truncate text-[13px] leading-tight', active ? 'text-white' : 'text-ink-100')}>
          <Highlight text={item.name} positions={positions} />
        </div>
        <div className="truncate text-[11px] leading-tight text-ink-400">{subtitle}</div>
      </div>
      <div className="relative flex shrink-0 items-center gap-1.5">
        {unverified && (
          <span title="Not reported by this Premiere build (or localized name). Apply will try its matchName." className="text-amber/80">
            <AlertTriangle className="h-3.5 w-3.5" />
          </span>
        )}
        <button
          type="button"
          aria-label={favorite ? 'Remove from favorites' : 'Add to favorites'}
          onClick={(e) => {
            e.stopPropagation();
            onToggleFavorite();
          }}
          className={cn(
            'rounded-md p-1 transition-opacity hover:bg-white/10',
            favorite ? 'text-amber opacity-100' : 'text-ink-400 opacity-0 group-hover:opacity-100',
            active && !favorite && 'opacity-60',
          )}
        >
          <Star className="h-3.5 w-3.5" fill={favorite ? 'currentColor' : 'none'} />
        </button>
        {running ? (
          <Spinner className="text-accent-soft" />
        ) : active ? (
          <Kbd keys="Enter" />
        ) : item.shortcut ? (
          <Kbd keys={item.shortcut} subtle />
        ) : null}
      </div>
    </div>
  );
});
