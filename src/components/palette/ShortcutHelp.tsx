import { Check, Copy, Keyboard } from 'lucide-react';
import { useState } from 'react';
import { useHost } from '../../app/HostProvider';
import { isWindowsCEP, launcherStatus, type LauncherStatus } from '../../lib/host/windowsHotkey';
import { useStore } from '../../lib/store/createStore';
import { settingsStore, updateSettings } from '../../lib/store/stores';
import { cn } from '../ui/cn';
import { Kbd } from '../ui/Kbd';
import { Switch } from '../ui/Switch';

export const PALETTE_MENU_NAME = 'PRE Quick Apply';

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

const messages: Record<LauncherStatus, string> = {
  starting: 'Starting Windows shortcut…',
  ready: 'Ready · Press the shortcut with the search window closed. No Premiere key assignment is needed.',
  disabled: 'Off · Use Window › Extensions › PRE Quick Apply.',
  failed: 'Windows could not run the shortcut helper. Check the installation and Windows app restrictions.',
  unavailable: 'CEP could not access Node or the shortcut settings. Check your installation and user folder permissions.',
  timeout: 'No response from the background extension. Restart Premiere after installing the Windows CEP build.',
};

function WindowsShortcut() {
  const enabled = useStore(settingsStore).windowsHotkey;
  const state = useStore(launcherStatus);
  return (
    <>
      <div className="flex items-center justify-between gap-2">
        Enable in Premiere on Windows
        <Switch checked={enabled} label="Enable in Premiere on Windows" onChange={(windowsHotkey) => updateSettings({ windowsHotkey })} />
      </div>
      <p role="status" className={cn(['failed', 'unavailable', 'timeout'].includes(state) && 'text-ui-danger')}>{messages[state]}</p>
      {enabled && <p>Remove conflicting assignments in Premiere. If a title editor also triggers search, try F8.</p>}
    </>
  );
}
export function ShortcutHelp({ className }: { className?: string }) {
  const { host } = useHost();
  const key = useStore(settingsStore).shortcuts['palette.open'];
  return (
    <div className={cn('space-y-2 text-[11.5px] leading-snug text-ui-dim', className)}>
      <div className="flex items-center gap-1.5 text-[12px] font-medium text-ui-text">
        <Keyboard className="h-3.5 w-3.5 text-ui-muted" strokeWidth={1.75} /> Timeline / Program Monitor <Kbd keys={key} />
      </div>
      {host.kind === 'cep' && isWindowsCEP() ? <WindowsShortcut /> : (
        <FallbackHelp uxp={host.kind === 'uxp'} shortcut={key} />
      )}
    </div>
  );
}

function FallbackHelp({ uxp, shortcut: key }: { uxp: boolean; shortcut: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <>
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
          {uxp ? '(Plugins, if available).' : '(Application › Window › Extensions).'}
        </li>
        <li>
          Assign <Kbd keys={key} /> here too. Resolve any conflict, then save. Repeat after changing Quick Apply in Settings.
        </li>
      </ol>
      <p className="text-[11px] text-ui-muted">
        {uxp
          ? 'UXP uses a panel. Install CEP for a standalone search window.'
          : 'The shortcut opens search directly, even when closed. If Premiere omits this command, use Window › Extensions › PRE Quick Apply.'}
      </p>
    </>
  );
}
