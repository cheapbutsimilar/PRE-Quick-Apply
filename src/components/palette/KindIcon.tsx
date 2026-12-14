import { ArrowRightLeft, AudioLines, ChevronsRight, Layers, Puzzle, Wand2 } from 'lucide-react';
import type { CatalogItem } from '../../lib/catalog';
import { cn } from '../ui/cn';

const ICONS: Record<CatalogItem['kind'], typeof Wand2> = {
  'video-effect': Wand2,
  'audio-effect': AudioLines,
  'video-transition': ArrowRightLeft,
  'audio-transition': ArrowRightLeft,
  preset: Layers,
  command: ChevronsRight,
};

/** Simple monochrome glyph — inherits the row's text colour. */
export function KindIcon({ item, className }: { item: CatalogItem; className?: string }) {
  const Icon = item.source === 'installed' ? Puzzle : ICONS[item.kind];
  return <Icon aria-hidden className={cn('h-3.5 w-3.5 shrink-0', className)} strokeWidth={1.75} />;
}
