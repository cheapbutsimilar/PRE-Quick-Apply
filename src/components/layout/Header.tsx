import { Zap } from 'lucide-react';
import { useHost } from '../../app/HostProvider';

/** Compact panel title bar: name on the left, plain-text status on the right. */
export function Header() {
  const { context, connected, host } = useHost();
  const seq = context?.sequence;
  const sel = context?.selection.length ?? 0;
  const status = !connected ? 'Not connected' : seq ? seq.name : 'No active sequence';

  return (
    <header className="flex h-8 shrink-0 items-center gap-2 px-2.5">
      <Zap className="h-3.5 w-3.5 text-ui-muted" strokeWidth={1.75} />
      <span className="whitespace-nowrap text-[12px] font-semibold text-ui-text">PRE Quick Apply</span>
      <span
        className="ml-auto min-w-0 truncate text-[11px] text-ui-muted"
        title={`${host.label}${context?.projectName ? ` · ${context.projectName}` : ''}`}
      >
        {host.kind === 'mock' && 'Mock · '}
        <span className={connected ? undefined : 'text-ui-danger'}>{status}</span>
        {sel > 0 && <span> · {sel} selected</span>}
      </span>
    </header>
  );
}
