import { Check, Copy, Keyboard } from 'lucide-react';
import { useState } from 'react';
import { cn } from '../ui/cn';
import { Kbd } from '../ui/Kbd';

export const PALETTE_MENU_NAME = 'PRE Quick Apply – Palette';

const isMac = typeof navigator !== 'undefined' && /mac/i.test(navigator.platform);

/** Clipboard that also works on CEP's file:// origin. */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try {
      ok = document.execCommand('copy');
    } catch {
      ok = false;
    }
    ta.remove();
    return ok;
  }
}

/** How to open the floating palette with one key, the way FX Console / AE Quick Apply work. */
export function ShortcutHelp({ className }: { className?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className={cn('space-y-2 text-[11.5px] leading-snug text-ui-dim', className)}>
      <div className="flex items-center gap-1.5 text-[12px] font-medium text-ui-text">
        <Keyboard className="h-3.5 w-3.5 text-ui-muted" strokeWidth={1.75} /> Open the palette with one key
      </div>
      <ol className="list-decimal space-y-1.5 pl-4 marker:text-ui-faint">
        <li>
          In Premiere Pro open <b className="font-medium text-ui-text">{isMac ? 'Premiere Pro › Keyboard Shortcuts…' : 'Edit › Keyboard Shortcuts…'}</b> <Kbd keys="Ctrl+Alt+K" />
        </li>
        <li>
          Search for the menu item{' '}
          <button
            type="button"
            onClick={() => void copyText(PALETTE_MENU_NAME).then((ok) => ok && (setCopied(true), setTimeout(() => setCopied(false), 1400)))}
            className="inline-flex items-center gap-1 rounded-sm border border-ui-line2 px-1 py-px text-ui-text hover:bg-ui-hover"
            title="Copy menu name"
          >
            {PALETTE_MENU_NAME}
            {copied ? <Check className="h-3 w-3 text-ui-accent" /> : <Copy className="h-3 w-3 text-ui-muted" />}
          </button>{' '}
          (Application › Window › Extensions).
        </li>
        <li>
          Assign a free key — e.g. <Kbd keys="Shift+Space" /> or <Kbd keys="Ctrl+Space" />. Press it to open, type, <Kbd keys="Enter" /> to apply, <Kbd keys="Esc" /> to close.
        </li>
      </ol>
      <p className="text-[11px] text-ui-muted">
        {isMac
          ? 'Not listed in your build? macOS System Settings › Keyboard › Keyboard Shortcuts › App Shortcuts → add Adobe Premiere Pro with the exact menu title above.'
          : 'Not listed in your build? Bind the Window › Extensions menu item with an OS tool such as AutoHotkey.'}
      </p>
    </div>
  );
}
