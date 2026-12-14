import { ArrowRightLeft, AudioLines, Command, Layers, Puzzle, Wand2 } from 'lucide-react';
import type { CatalogItem } from '../../lib/catalog';
import { cn } from '../ui/cn';

const STYLE: Record<CatalogItem['kind'], { icon: typeof Wand2; tint: string }> = {
  'video-effect': { icon: Wand2, tint: 'from-[#7c8cff]/30 to-[#7c8cff]/5 text-[#b3bcff] ring-[#7c8cff]/25' },
  'audio-effect': { icon: AudioLines, tint: 'from-[#4ade9b]/25 to-[#4ade9b]/5 text-[#8ff0c2] ring-[#4ade9b]/20' },
  'video-transition': { icon: ArrowRightLeft, tint: 'from-[#fbbf5a]/25 to-[#fbbf5a]/5 text-[#fcd68f] ring-[#fbbf5a]/20' },
  'audio-transition': { icon: ArrowRightLeft, tint: 'from-[#2dd4bf]/25 to-[#2dd4bf]/5 text-[#7eeadb] ring-[#2dd4bf]/20' },
  preset: { icon: Layers, tint: 'from-[#f472b6]/25 to-[#f472b6]/5 text-[#f9a8d4] ring-[#f472b6]/20' },
  command: { icon: Command, tint: 'from-white/15 to-white/[0.03] text-ink-100 ring-white/10' },
};

export function KindIcon({ item, size = 'md' }: { item: CatalogItem; size?: 'sm' | 'md' }) {
  const s = STYLE[item.kind];
  const Icon = item.source === 'installed' ? Puzzle : s.icon;
  return (
    <span
      className={cn(
        'grid shrink-0 place-items-center rounded-[8px] bg-gradient-to-b ring-1',
        size === 'md' ? 'h-7 w-7' : 'h-5 w-5 rounded-[6px]',
        s.tint,
      )}
    >
      <Icon className={size === 'md' ? 'h-[15px] w-[15px]' : 'h-3 w-3'} strokeWidth={2} />
    </span>
  );
}
