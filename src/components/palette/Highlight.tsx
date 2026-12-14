import { Fragment } from 'react';

/** Render text with matched character positions emphasised. */
export function Highlight({ text, positions }: { text: string; positions: readonly number[] }) {
  if (positions.length === 0) return <>{text}</>;
  const set = new Set(positions);
  const chunks: { s: string; hit: boolean }[] = [];
  for (let i = 0; i < text.length; i++) {
    const hit = set.has(i);
    const last = chunks[chunks.length - 1];
    if (last && last.hit === hit) last.s += text[i];
    else chunks.push({ s: text[i], hit });
  }
  return (
    <>
      {chunks.map((c, i) =>
        c.hit ? (
          <mark key={i} className="rounded-[3px] bg-accent/20 px-[1px] text-white">
            {c.s}
          </mark>
        ) : (
          <Fragment key={i}>{c.s}</Fragment>
        ),
      )}
    </>
  );
}
